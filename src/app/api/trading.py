"""Trading API endpoints — signals, approval, trades, portfolio."""

from datetime import datetime, timezone
from typing import Literal

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.collector.binance_client import BinanceClient
from app.costs.service import capture_snapshot
from app.database.database import SessionLocal, get_db
from app.database.models import (
    MARKET_PERP,
    PaperOrder,
    PaperTrade,
    PortfolioState,
    Signal,
    StrategyConfig,
)
from app.api.reason_codes import reason_code, with_reason_code
from app.metrics import portfolio_max_drawdown_pct
from app.strategy.risk_manager import get_current_portfolio, ledger_start, ledger_trades
from app.strategy.marks import accrued_funding, mark_price, unrealized_pnl
from app.strategy.approval_service import (
    approve_signal,
    get_pending_signals,
    get_signal_history,
    reject_signal,
)
from app.strategy.paper_executor import check_open_trades_against_candles, close_trade_manually
from app.strategy.strategy_engine import scan_all_symbols, scan_for_signals

router = APIRouter(prefix="/api/trading", tags=["trading"])
logger = structlog.get_logger()


# ── Schemas ──────────────────────────────────────────────


class ApproveRequest(BaseModel):
    approved_by: str = "user"
    note: str | None = None
    order_type: Literal["MARKET", "LIMIT"] = "MARKET"
    limit_price: float | None = Field(None, gt=0)


class RejectRequest(BaseModel):
    reason: str
    rejected_by: str = "user"


# ── Signals ──────────────────────────────────────────────


@router.get("/signals/pending")
def list_pending_signals():
    """Get all signals awaiting human approval."""
    return {"signals": [with_reason_code(s) for s in get_pending_signals()]}


@router.get("/signals/history")
def list_signal_history(
    symbol: str | None = None,
    limit: int = Query(default=50, le=200),
):
    """Get signal history with approval status."""
    return {"signals": [with_reason_code(s) for s in get_signal_history(symbol=symbol, limit=limit)]}


@router.get("/signals/{signal_uid}")
def get_signal(signal_uid: str, db: Session = Depends(get_db)):
    """Get a specific signal by UID."""
    signal = db.query(Signal).filter_by(signal_uid=signal_uid).first()
    if not signal:
        raise HTTPException(404, "Signal not found")
    return {
        "signal_uid": signal.signal_uid,
        "symbol": signal.symbol,
        "direction": signal.direction,
        "status": signal.status,
        "approval_status": signal.approval_status,
        "score_total": signal.score_total,
        "score_trend": signal.score_trend,
        "score_pullback": signal.score_pullback,
        "score_momentum": signal.score_momentum,
        "score_volume": signal.score_volume,
        "score_rr": signal.score_rr,
        "entry_price": signal.entry_price,
        "stop_loss": signal.stop_loss,
        "take_profit": signal.take_profit,
        "position_size_usdt": signal.position_size_usdt,
        "position_size_qty": signal.position_size_qty,
        "planned_rr": signal.planned_rr,
        "risk_usdt": signal.risk_usdt,
        "trend_1d": signal.trend_1d,
        "setup_description": signal.setup_description,
        "rejection_reason": signal.rejection_reason,
        "rejection_code": reason_code(signal.rejection_reason),
        "created_at": signal.created_at.isoformat(),
        "expires_at": signal.expires_at.isoformat() if signal.expires_at else None,
        "approved_at": signal.approved_at.isoformat() if signal.approved_at else None,
    }


# ── Approval ─────────────────────────────────────────────

REFRESH_BOOK_ON_APPROVAL = True  # tests switch this off (no network)

_ERROR_STATUS = {
    "NOT_FOUND": 404,
    "CONFLICT": 409,
    "EXPIRED": 409,
    "NOT_ACTIONABLE": 409,
    "NO_CONFIG": 503,
    "ORDER_REJECTED": 409,
    "BAD_ORDER": 400,
    "EXECUTION_FAILED": 500,
    "ERROR": 500,
}



async def _refresh_order_book(signal_uid: str) -> None:
    """Capture a fresh public order book for the signal's symbol (read-only market data).

    Failure is not fatal: execution then sees the newest stored snapshot and refuses the
    entry explicitly if it is missing or stale.
    """
    db = SessionLocal()
    client = BinanceClient()
    try:
        sig = db.query(Signal).filter_by(signal_uid=signal_uid).first()
        if sig is not None and sig.approval_status == "PENDING":
            await capture_snapshot(db, client, sig.symbol)
            if sig.direction == "SHORT":   # SHORT fills on the USD-M perp book shape
                await capture_snapshot(db, client, sig.symbol, MARKET_PERP)
    except Exception as e:
        logger.warning("Order book refresh before approval failed", error=str(e))
    finally:
        await client.close()
        db.close()


@router.post("/signals/{signal_uid}/approve")
async def approve(signal_uid: str, body: ApproveRequest):
    """Approve a signal: simulate the entry order at the current market (never a real order)."""
    if REFRESH_BOOK_ON_APPROVAL:
        await _refresh_order_book(signal_uid)
    result = await run_in_threadpool(
        approve_signal, signal_uid, approved_by=body.approved_by, note=body.note,
        order_type=body.order_type, limit_price=body.limit_price,
    )
    if "error" in result:
        raise HTTPException(_ERROR_STATUS.get(result.get("code"), 400), result["error"])
    return result


@router.post("/signals/{signal_uid}/reject")
def reject(signal_uid: str, body: RejectRequest):
    """Reject a signal with a reason."""
    result = reject_signal(signal_uid, reason=body.reason, rejected_by=body.rejected_by)
    if "error" in result:
        raise HTTPException(_ERROR_STATUS.get(result.get("code"), 400), result["error"])
    return result


# ── Strategy Scan ────────────────────────────────────────


@router.post("/scan")
def trigger_scan():
    """Trigger a manual strategy scan for all symbols."""
    results = scan_all_symbols()
    return {"results": results}


@router.post("/scan/{symbol}")
def trigger_scan_symbol(symbol: str):
    """Trigger a manual strategy scan for a specific symbol."""
    results = scan_for_signals(symbol.upper())
    return {"results": results}


# ── Paper Trades ─────────────────────────────────────────


@router.get("/trades")
def list_trades(
    status: str | None = None,
    symbol: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    """List paper trades with optional filters, newest first; page with offset/limit (total = all matches)."""
    query = db.query(PaperTrade).order_by(PaperTrade.created_at.desc())
    if status:
        if status == "OPEN":
            query = query.filter_by(status="OPEN")
        elif status == "CLOSED":
            query = query.filter(PaperTrade.status.like("CLOSED_%"))
    if symbol:
        query = query.filter_by(symbol=symbol.upper())
    total = query.count()
    trades = query.offset(offset).limit(limit).all()

    return {
        "count": len(trades),
        "total": total,
        "offset": offset,
        "limit": limit,
        "trades": [
            {
                "trade_uid": t.trade_uid,
                "signal_uid": t.signal_uid,
                "symbol": t.symbol,
                "direction": t.direction,
                "status": t.status,
                "actual_entry": t.actual_entry,
                "stop_loss": t.stop_loss,
                "take_profit": t.take_profit,
                "quantity": t.quantity,
                "notional_usdt": t.notional_usdt,
                "entry_fee": t.entry_fee,
                "exit_price": t.exit_price,
                "exit_reason": t.exit_reason,
                "net_pnl": t.net_pnl,
                "net_pnl_pct": t.net_pnl_pct,
                "realized_rr": t.realized_rr,
                "hold_duration_hours": t.hold_duration_hours,
                **_trade_costs(t),
                "entry_time": t.entry_time.isoformat(),
                "exit_time": t.exit_time.isoformat() if t.exit_time else None,
            }
            for t in trades
        ],
    }


def _trade_costs(t: PaperTrade) -> dict:
    return {
        "requested_quantity": t.requested_quantity,
        "entry_mid": t.entry_mid,
        "exit_mid": t.exit_mid,
        "exit_fee": t.exit_fee,
        "gross_pnl": t.gross_pnl,
        "total_fees": t.total_fees,
        "total_costs": t.total_costs,
        "market": t.market,
        "funding_pnl": t.funding_pnl,
        "funding_events": t.funding_events,
        "entry_basis_bps": t.entry_basis_bps,
        "exit_basis_bps": t.exit_basis_bps,
        "costs": {
            "entry": {"fee": t.entry_fee, "spread": t.entry_spread_cost,
                      "slippage": t.entry_slippage_cost, "impact": t.entry_impact_cost},
            "exit": {"fee": t.exit_fee, "spread": t.exit_spread_cost,
                     "slippage": t.exit_slippage_cost, "impact": t.exit_impact_cost},
        },
        "entry_order_uid": t.entry_order_uid,
        "exit_order_uid": t.exit_order_uid,
    }


def _order_dict(o: PaperOrder) -> dict:
    f = lambda x: None if x is None else float(x)  # noqa: E731
    return {
        "order_uid": o.order_uid, "signal_uid": o.signal_uid, "trade_uid": o.trade_uid,
        "purpose": o.purpose, "exit_reason": o.exit_reason, "symbol": o.symbol,
        "market": o.market, "side": o.side,
        "order_type": o.order_type, "time_in_force": o.time_in_force,
        "limit_price": f(o.limit_price), "requested_qty": f(o.requested_qty),
        "filled_qty": f(o.filled_qty), "avg_fill_price": f(o.avg_fill_price),
        "reference_price": f(o.reference_price), "status": o.status,
        "reject_code": o.reject_code, "reject_reason": o.reject_reason,
        "market_data_source": o.market_data_source, "snapshot_id": o.snapshot_id,
        "snapshot_age_seconds": o.snapshot_age_seconds, "assumption_set_id": o.assumption_set_id,
        "cost_record_id": o.cost_record_id, "warnings": o.warnings,
        "created_at": o.created_at.isoformat() if o.created_at else None,
        "simulated": True,
    }


@router.get("/orders")
def list_orders(
    status: str | None = Query(None, description="FILLED / PARTIALLY_FILLED / REJECTED"),
    purpose: str | None = Query(None, description="ENTRY / EXIT"),
    symbol: str | None = None,
    limit: int = Query(default=50, le=500),
    db: Session = Depends(get_db),
):
    """Simulated orders (entry and exit), including rejected attempts with their reason."""
    q = db.query(PaperOrder).order_by(PaperOrder.created_at.desc(), PaperOrder.id.desc())
    if status:
        q = q.filter(PaperOrder.status == status.upper())
    if purpose:
        q = q.filter(PaperOrder.purpose == purpose.upper())
    if symbol:
        q = q.filter(PaperOrder.symbol == symbol.upper())
    rows = q.limit(limit).all()
    return {"count": len(rows), "orders": [_order_dict(o) for o in rows]}


@router.get("/positions")
def list_positions(state: Literal["open", "closed"] = "open",
                   limit: int = Query(default=100, le=500), db: Session = Depends(get_db)):
    """Open positions marked to market, or closed positions with realized net PnL.

    Mark convention: newest order book mid if <= 10 min old, else the newest 1h candle
    close (mark_source says which); unrealized = (mark - entry fill) x qty x side - entry fee
    + funding accrued so far (perp SHORT positions; exit costs not deducted). No mark ->
    unrealized_pnl is null, not 0.
    """
    now = datetime.now(timezone.utc)
    if state == "open":
        rows = db.query(PaperTrade).filter_by(status="OPEN").order_by(PaperTrade.entry_time.desc()).all()
        out = []
        for t in rows:
            m = mark_price(db, t.symbol, now)
            u = unrealized_pnl(t, m)
            fund = accrued_funding(db, t, now)
            out.append({
                "trade_uid": t.trade_uid, "signal_uid": t.signal_uid, "symbol": t.symbol,
                "direction": t.direction,
                "quantity": t.quantity, "entry_price": t.actual_entry, "entry_mid": t.entry_mid,
                "stop_loss": t.stop_loss, "take_profit": t.take_profit,
                "notional_usdt": t.notional_usdt, "entry_fee": t.entry_fee,
                "entry_time": t.entry_time.isoformat(),
                "mark_price": m.price if m else None, "mark_source": m.source if m else None,
                "mark_as_of": m.as_of.isoformat() if m else None,
                "unrealized_pnl": None if u is None else u + fund,
                "unrealized_excludes_exit_costs": True,
                "market": t.market, "accrued_funding": fund,
                "entry_basis_bps": t.entry_basis_bps,
            })
        return {"state": "open", "count": len(out), "positions": out}
    rows = (db.query(PaperTrade).filter(PaperTrade.status.like("CLOSED_%"))
            .order_by(PaperTrade.exit_time.desc()).limit(limit).all())
    return {"state": "closed", "count": len(rows), "positions": [
        {"trade_uid": t.trade_uid, "signal_uid": t.signal_uid, "symbol": t.symbol,
         "direction": t.direction, "status": t.status, "exit_reason": t.exit_reason, "quantity": t.quantity,
         "entry_price": t.actual_entry, "exit_price": t.exit_price,
         "entry_time": t.entry_time.isoformat(),
         "exit_time": t.exit_time.isoformat() if t.exit_time else None,
         "net_pnl": t.net_pnl, "realized_rr": t.realized_rr, **_trade_costs(t)}
        for t in rows]}


@router.get("/pipeline")
def pipeline_summary(db: Session = Depends(get_db)):
    """Counts per stage: signals -> approvals -> simulated orders -> trades -> positions.

    Rejected, watchlist, expired and not-actionable signals never count as executions;
    only filled/partially filled ENTRY orders create trades.
    """
    def counts(col, model):
        return {k: v for k, v in db.query(col, func.count()).select_from(model).group_by(col).all()}

    sig_class = counts(Signal.status, Signal)
    approval = counts(Signal.approval_status, Signal)
    entry_orders = {k: v for k, v in db.query(PaperOrder.status, func.count())
                    .filter(PaperOrder.purpose == "ENTRY").group_by(PaperOrder.status).all()}
    exit_orders = db.query(func.count()).select_from(PaperOrder).filter(PaperOrder.purpose == "EXIT").scalar()
    trades = db.query(func.count()).select_from(PaperTrade).scalar()
    open_pos = db.query(func.count()).select_from(PaperTrade).filter(PaperTrade.status == "OPEN").scalar()
    closed_pos = (db.query(func.count()).select_from(PaperTrade)
                  .filter(PaperTrade.status.like("CLOSED_%")).scalar())
    return {
        "signals_generated": {"total": sum(sig_class.values()), "by_class": sig_class},
        "signals_by_approval_status": approval,
        "signals_approved": approval.get("APPROVED", 0),
        "orders_simulated": {"entry": entry_orders, "entry_total": sum(entry_orders.values()),
                             "exit_total": exit_orders},
        "paper_trades_executed": trades,
        "open_positions": open_pos,
        "closed_positions": closed_pos,
    }


async def _sync_funding_for(trade_uid: str) -> None:
    """Perp trades settle funding up to the close: fetch new public funding rates first."""
    from app.costs.service import sync_funding_rates
    db = SessionLocal()
    client = None
    try:
        t = db.query(PaperTrade).filter_by(trade_uid=trade_uid, status="OPEN").first()
        if t is not None and t.market == MARKET_PERP:
            client = BinanceClient()
            await sync_funding_rates(db, client, t.symbol)
    except Exception as e:  # never block a close; settlement flags missing funding data
        logger.error("Funding sync before manual close failed", trade_uid=trade_uid, error=str(e))
    finally:
        db.close()
        if client is not None:
            await client.close()


@router.post("/trades/{trade_uid}/close")
async def manual_close(trade_uid: str, reason: str = "MANUAL"):
    """Manually close an open paper trade."""
    await _sync_funding_for(trade_uid)
    result = await run_in_threadpool(close_trade_manually, trade_uid, reason=reason)
    if not result:
        raise HTTPException(404, "Trade not found or already closed")
    return result


@router.post("/check-exits")
def trigger_exit_check():
    """Manually trigger SL/TP checks against latest candles."""
    results = check_open_trades_against_candles()
    return {"closed": len(results), "details": results}


# ── Portfolio ────────────────────────────────────────────


def _open_notional(db: Session, config: StrategyConfig | None) -> float:
    """Entry notional (USDT) of the open paper positions in the active ledger."""
    q = ledger_trades(db.query(func.coalesce(func.sum(PaperTrade.notional_usdt), 0.0))
                      .filter(PaperTrade.status == "OPEN"), config)
    return round(float(q.scalar() or 0.0), 2)


def _exposure_pct(open_notional: float, equity: float | None) -> float | None:
    """Open notional as a % of equity; None when equity is unknown."""
    if not equity:
        return None
    return round(open_notional / equity * 100, 2)


@router.get("/portfolio")
def get_portfolio(db: Session = Depends(get_db)):
    """Get current portfolio state (of the active strategy's ledger when it has one)."""
    config = (db.query(StrategyConfig).filter_by(is_active=True)
              .order_by(StrategyConfig.version.desc()).first())
    portfolio = get_current_portfolio(db, config)
    open_notional = _open_notional(db, config)
    if not portfolio:
        # No snapshot yet. Only when no trade exists in the ledger is the account provably at
        # its configured starting equity; otherwise the value is unavailable (never invented).
        pristine = (config is not None
                    and ledger_trades(db.query(PaperTrade.id), config).first() is None)
        eq = float(config.paper_equity) if pristine else None
        return {
            "equity": eq,
            "cash": eq,
            "unrealized_pnl": 0.0 if pristine else None,
            "realized_pnl": 0.0 if pristine else None,
            "open_positions": 0 if pristine else None,
            "total_trades": 0 if pristine else None,
            "win_count": 0 if pristine else None,
            "loss_count": 0 if pristine else None,
            "win_rate": None,
            "max_drawdown_pct": None,
            "historical_max_drawdown_pct": None,
            "peak_equity": eq,
            "aggregate_risk_usdt": 0.0 if pristine else None,
            "open_notional_usdt": open_notional,
            "exposure_pct": _exposure_pct(open_notional, eq),
            "snapshot_at": None,
            "source": "INITIAL_PAPER_EQUITY" if pristine else "UNAVAILABLE",
        }

    total = portfolio.win_count + portfolio.loss_count
    win_rate = (portfolio.win_count / total * 100) if total > 0 else None

    return {
        "equity": portfolio.equity,
        "cash": portfolio.cash,
        "unrealized_pnl": portfolio.unrealized_pnl,
        "realized_pnl": portfolio.realized_pnl,
        "open_positions": portfolio.open_positions,
        "total_trades": portfolio.total_trades,
        "win_count": portfolio.win_count,
        "loss_count": portfolio.loss_count,
        "win_rate": round(win_rate, 2) if win_rate is not None else None,
        "max_drawdown_pct": portfolio.max_drawdown_pct,   # drawdown at this snapshot
        "historical_max_drawdown_pct": portfolio_max_drawdown_pct(db, ledger_start(config)),
        "ledger_start": ledger_start(config).isoformat() if ledger_start(config) else None,
        "peak_equity": portfolio.peak_equity,
        "aggregate_risk_usdt": portfolio.aggregate_risk_usdt,
        "open_notional_usdt": open_notional,
        "exposure_pct": _exposure_pct(open_notional, portfolio.equity),
        "snapshot_at": portfolio.snapshot_at.isoformat(),
        "source": "PORTFOLIO_SNAPSHOT",
    }


@router.get("/portfolio/history")
def get_portfolio_history(
    limit: int = Query(default=100, le=500),
    db: Session = Depends(get_db),
):
    """Get portfolio equity history (for equity curve), from the active ledger's start."""
    config = (db.query(StrategyConfig).filter_by(is_active=True)
              .order_by(StrategyConfig.version.desc()).first())
    start = ledger_start(config)
    q = db.query(PortfolioState)
    if start is not None:
        q = q.filter(PortfolioState.snapshot_at >= start)
    snapshots = (
        q.order_by(PortfolioState.snapshot_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "snapshots": [
            {
                "equity": s.equity,
                "realized_pnl": s.realized_pnl,
                "open_positions": s.open_positions,
                "max_drawdown_pct": s.max_drawdown_pct,
                "snapshot_at": s.snapshot_at.isoformat(),
            }
            for s in snapshots
        ]
    }


# ── Strategy Config ──────────────────────────────────────


@router.get("/config")
def get_strategy_config(db: Session = Depends(get_db)):
    """Get the active strategy configuration."""
    config = (
        db.query(StrategyConfig)
        .filter_by(is_active=True)
        .order_by(StrategyConfig.version.desc())
        .first()
    )
    if not config:
        raise HTTPException(404, "No active strategy config")
    return {
        "version": config.version,
        "name": config.name,
        "paper_equity": config.paper_equity,
        "risk_per_trade_pct": config.risk_per_trade_pct,
        "max_position_pct": config.max_position_pct,
        "strategy_type": config.strategy_type,
        "sma_length": config.sma_length,
        "vol_target_pct": config.vol_target_pct,
        "allow_short": config.allow_short,
        "short_module": config.short_module,
        "regime_sma_length": config.regime_sma_length,
        "max_concurrent_positions": config.max_concurrent_positions,
        "min_reward_risk_ratio": config.min_reward_risk_ratio,
        "maker_fee_pct": config.maker_fee_pct,
        "taker_fee_pct": config.taker_fee_pct,
        "slippage_pct": config.slippage_pct,
        "score_thresholds": {
            "reject_below": config.reject_below,
            "watchlist_below": config.watchlist_below,
            "strong_above": config.strong_above,
        },
        "score_weights": {
            "trend": config.weight_trend,
            "pullback": config.weight_pullback,
            "momentum": config.weight_momentum,
            "volume": config.weight_volume,
            "rr": config.weight_rr,
        },
        "short_rules": _short_rules(config),
        "is_active": config.is_active,
        "created_at": config.created_at.isoformat(),
    }


def _short_rules(config: StrategyConfig) -> dict | None:
    """RS-1 short book parameters as the strategy module applies them (None when it is off)."""
    from app.strategy import sma_trend as st

    if not st.short_enabled(config):
        return None
    return {
        "module": config.short_module,
        "regime_symbol": st.REGIME_SYMBOL,
        "regime_sma_length": st.regime_length(config),
        "sma_length": st.sma_length(config),
        "slope_lag_days": st.SLOPE_LAG,
        "touch_window_days": st.TOUCH_WINDOW,
        "stop_window_days": st.STOP_WINDOW,
        "min_stop_pct": st.MIN_STOP_FRAC * 100,
        "target_r": float(config.short_target_r or st.DEFAULT_TARGET_R),
        "max_days": int(config.short_max_days or st.DEFAULT_MAX_DAYS),
    }


@router.get("/strategy-versions")
def list_strategy_versions(db: Session = Depends(get_db)):
    """Every strategy version on record (newest first) with its role and how often it was tested."""
    from app.database.models import BacktestRun, StrategyExperiment

    bt = dict(db.query(BacktestRun.strategy_version, func.count(BacktestRun.id))
              .group_by(BacktestRun.strategy_version).all())
    bt_last = dict(db.query(BacktestRun.strategy_version, func.max(BacktestRun.started_at))
                   .group_by(BacktestRun.strategy_version).all())
    as_candidate = dict(db.query(StrategyExperiment.candidate_version, func.count(StrategyExperiment.id))
                        .group_by(StrategyExperiment.candidate_version).all())
    as_baseline = dict(db.query(StrategyExperiment.baseline_version, func.count(StrategyExperiment.id))
                       .group_by(StrategyExperiment.baseline_version).all())
    rows = db.query(StrategyConfig).order_by(StrategyConfig.version.desc()).all()
    return {"versions": [
        {"version": c.version, "name": c.name, "description": c.description,
         "strategy_type": c.strategy_type, "role": c.role, "parent_version": c.parent_version,
         "is_active": c.is_active,
         "created_at": c.created_at.isoformat() if c.created_at else None,
         "ledger_start": c.ledger_start.isoformat() if c.ledger_start else None,
         "backtests": int(bt.get(c.version, 0)),
         "last_backtest_at": bt_last[c.version].isoformat() if bt_last.get(c.version) else None,
         "experiments_as_candidate": int(as_candidate.get(c.version, 0)),
         "experiments_as_baseline": int(as_baseline.get(c.version, 0))}
        for c in rows]}
