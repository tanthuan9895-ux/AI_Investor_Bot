"""Trading API endpoints — signals, approval, trades, portfolio."""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.database.models import PaperTrade, PortfolioState, Signal, StrategyConfig
from app.strategy.approval_service import (
    approve_signal,
    get_pending_signals,
    get_signal_history,
    reject_signal,
)
from app.strategy.paper_executor import check_open_trades_against_candles, close_trade_manually
from app.strategy.risk_manager import get_open_positions, update_portfolio_snapshot
from app.strategy.strategy_engine import scan_all_symbols, scan_for_signals

router = APIRouter(prefix="/api/trading", tags=["trading"])


# ── Schemas ──────────────────────────────────────────────


class ApproveRequest(BaseModel):
    approved_by: str = "user"
    note: str | None = None


class RejectRequest(BaseModel):
    reason: str
    rejected_by: str = "user"


# ── Signals ──────────────────────────────────────────────


@router.get("/signals/pending")
def list_pending_signals():
    """Get all signals awaiting human approval."""
    return {"signals": get_pending_signals()}


@router.get("/signals/history")
def list_signal_history(
    symbol: str | None = None,
    limit: int = Query(default=50, le=200),
):
    """Get signal history with approval status."""
    return {"signals": get_signal_history(symbol=symbol, limit=limit)}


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
        "created_at": signal.created_at.isoformat(),
        "expires_at": signal.expires_at.isoformat() if signal.expires_at else None,
        "approved_at": signal.approved_at.isoformat() if signal.approved_at else None,
    }


# ── Approval ─────────────────────────────────────────────

_ERROR_STATUS = {
    "NOT_FOUND": 404,
    "CONFLICT": 409,
    "EXPIRED": 409,
    "NOT_ACTIONABLE": 409,
    "NO_CONFIG": 503,
    "EXECUTION_FAILED": 500,
    "ERROR": 500,
}



@router.post("/signals/{signal_uid}/approve")
def approve(signal_uid: str, body: ApproveRequest):
    """Approve a signal for paper execution."""
    result = approve_signal(signal_uid, approved_by=body.approved_by, note=body.note)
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
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
):
    """List paper trades with optional filters."""
    query = db.query(PaperTrade).order_by(PaperTrade.created_at.desc())
    if status:
        if status == "OPEN":
            query = query.filter_by(status="OPEN")
        elif status == "CLOSED":
            query = query.filter(PaperTrade.status.like("CLOSED_%"))
    if symbol:
        query = query.filter_by(symbol=symbol.upper())
    trades = query.limit(limit).all()

    return {
        "count": len(trades),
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
                "entry_time": t.entry_time.isoformat(),
                "exit_time": t.exit_time.isoformat() if t.exit_time else None,
            }
            for t in trades
        ],
    }


@router.post("/trades/{trade_uid}/close")
def manual_close(trade_uid: str, reason: str = "MANUAL"):
    """Manually close an open paper trade."""
    result = close_trade_manually(trade_uid, reason=reason)
    if not result:
        raise HTTPException(404, "Trade not found or already closed")
    return result


@router.post("/check-exits")
def trigger_exit_check():
    """Manually trigger SL/TP checks against latest candles."""
    results = check_open_trades_against_candles()
    return {"closed": len(results), "details": results}


# ── Portfolio ────────────────────────────────────────────


@router.get("/portfolio")
def get_portfolio(db: Session = Depends(get_db)):
    """Get current portfolio state."""
    portfolio = (
        db.query(PortfolioState)
        .order_by(PortfolioState.snapshot_at.desc())
        .first()
    )
    if not portfolio:
        return {
            "equity": 10000.0,
            "cash": 10000.0,
            "unrealized_pnl": 0,
            "realized_pnl": 0,
            "open_positions": 0,
            "total_trades": 0,
            "win_rate": 0,
            "max_drawdown_pct": 0,
        }

    total = portfolio.win_count + portfolio.loss_count
    win_rate = (portfolio.win_count / total * 100) if total > 0 else 0

    return {
        "equity": portfolio.equity,
        "cash": portfolio.cash,
        "unrealized_pnl": portfolio.unrealized_pnl,
        "realized_pnl": portfolio.realized_pnl,
        "open_positions": portfolio.open_positions,
        "total_trades": portfolio.total_trades,
        "win_count": portfolio.win_count,
        "loss_count": portfolio.loss_count,
        "win_rate": round(win_rate, 2),
        "max_drawdown_pct": portfolio.max_drawdown_pct,
        "peak_equity": portfolio.peak_equity,
        "aggregate_risk_usdt": portfolio.aggregate_risk_usdt,
        "snapshot_at": portfolio.snapshot_at.isoformat(),
    }


@router.get("/portfolio/history")
def get_portfolio_history(
    limit: int = Query(default=100, le=500),
    db: Session = Depends(get_db),
):
    """Get portfolio equity history (for equity curve)."""
    snapshots = (
        db.query(PortfolioState)
        .order_by(PortfolioState.snapshot_at.desc())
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
        "is_active": config.is_active,
        "created_at": config.created_at.isoformat(),
    }
