"""
Risk manager — enforces position sizing, exposure limits, and trade discipline.
All calculations are deterministic.

Rules:
- Max 0.5% equity risk per trade
- Max concurrent positions = StrategyConfig.max_concurrent_positions (default 4)
- Aggregate open risk <= 2% of equity across all symbols (planned risk, not slipped)
- Min 1:2 R:R ratio
- Track aggregate open risk
- Spot, no leverage: position notional (+ fee buffer) must fit in available virtual cash
- No martingale, no averaging down
"""

from dataclasses import dataclass
from datetime import datetime, timezone

import structlog
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import PaperTrade, PortfolioState, Signal, StrategyConfig
from app.strategy.sma_trend import is_sma_trend

logger = structlog.get_logger()

CASH_FEE_BUFFER = 0.002  # room for entry fee + slippage when checking cash before execution


@dataclass
class RiskCheck:
    """Result of a pre-trade risk check."""
    approved: bool
    reason: str
    current_equity: float
    open_positions: int
    aggregate_risk_usdt: float
    max_risk_per_trade: float
    signal_risk_usdt: float


def ledger_start(config: StrategyConfig | None) -> datetime | None:
    """Start of the active paper ledger (None = the whole trade history)."""
    start = getattr(config, "ledger_start", None) if config is not None else None
    if start is not None and start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    return start


def ledger_trades(query, config: StrategyConfig | None):
    """Restrict a PaperTrade query to the trades of the active ledger."""
    start = ledger_start(config)
    return query.filter(PaperTrade.entry_time >= start) if start is not None else query


def get_current_portfolio(db: Session, config: StrategyConfig | None = None) -> PortfolioState | None:
    """Get the latest portfolio snapshot (of the active ledger when `config` has one)."""
    q = db.query(PortfolioState)
    start = ledger_start(config)
    if start is not None:
        q = q.filter(PortfolioState.snapshot_at >= start)
    return q.order_by(PortfolioState.snapshot_at.desc()).first()


def get_open_positions(db: Session) -> list[PaperTrade]:
    """Get all currently open paper trades."""
    return db.query(PaperTrade).filter_by(status="OPEN").all()


def calculate_aggregate_risk(open_trades: list[PaperTrade], db: Session) -> float:
    """Sum the PLANNED risk of all open positions.

    Planned risk is the risk budget the signal was sized for (Signal.risk_usdt,
    i.e. planned entry-to-stop distance x quantity). Execution costs such as
    slippage are tracked separately as costs, not as extra risk budget; otherwise
    every fill would consume slightly more than its budget and the last slot
    allowed by max_concurrent_positions could never be used.
    """
    if not open_trades:
        return 0.0
    planned = dict(
        db.query(Signal.signal_uid, Signal.risk_usdt)
        .filter(Signal.signal_uid.in_([t.signal_uid for t in open_trades]))
        .all()
    )
    total = 0.0
    for trade in open_trades:
        risk = planned.get(trade.signal_uid)
        if risk is None:  # signal row missing: fall back to planned entry distance
            risk = (abs(trade.planned_entry - trade.stop_loss) * trade.quantity
                    if trade.stop_loss is not None else trade.notional_usdt)
        total += risk
    return round(total, 2)


def check_risk(signal: Signal, config: StrategyConfig) -> RiskCheck:
    """
    Pre-trade risk validation.

    Checks:
    1. Max concurrent positions not exceeded
    2. Aggregate risk within budget
    3. Signal risk within per-trade limit
    4. R:R meets minimum
    5. No duplicate symbol/direction (no averaging down)
    """
    db = SessionLocal()
    try:
        portfolio = get_current_portfolio(db, config)
        equity = portfolio.equity if portfolio else config.paper_equity

        open_trades = get_open_positions(db)
        open_count = len(open_trades)
        aggregate_risk = calculate_aggregate_risk(open_trades, db)

        max_risk_per_trade = equity * (config.risk_per_trade_pct / 100)

        # Check 1: Max concurrent positions
        if open_count >= config.max_concurrent_positions:
            return RiskCheck(
                approved=False,
                reason=f"Max positions reached ({open_count}/{config.max_concurrent_positions})",
                current_equity=equity,
                open_positions=open_count,
                aggregate_risk_usdt=aggregate_risk,
                max_risk_per_trade=max_risk_per_trade,
                signal_risk_usdt=signal.risk_usdt,
            )

        # SMA_TREND has no stop: risk is bounded by volatility sizing and the notional cap
        # (applied when the signal is sized), so the stop-based checks 2, 3 and 4 do not apply.
        stop_based = not is_sma_trend(config)

        # Check 2: Per-trade risk limit
        if stop_based and signal.risk_usdt > max_risk_per_trade * 1.05:  # 5% tolerance
            return RiskCheck(
                approved=False,
                reason=f"Signal risk {signal.risk_usdt:.2f} > max {max_risk_per_trade:.2f}",
                current_equity=equity,
                open_positions=open_count,
                aggregate_risk_usdt=aggregate_risk,
                max_risk_per_trade=max_risk_per_trade,
                signal_risk_usdt=signal.risk_usdt,
            )

        # Check 3: Aggregate risk (max 2% of equity across all positions)
        max_aggregate = equity * 0.02
        if stop_based and aggregate_risk + signal.risk_usdt > max_aggregate + 1e-6:  # float tolerance only
            return RiskCheck(
                approved=False,
                reason=f"Aggregate risk would be {aggregate_risk + signal.risk_usdt:.2f} > max {max_aggregate:.2f}",
                current_equity=equity,
                open_positions=open_count,
                aggregate_risk_usdt=aggregate_risk,
                max_risk_per_trade=max_risk_per_trade,
                signal_risk_usdt=signal.risk_usdt,
            )

        # Check 3b: Spot has no leverage - the position must be payable from virtual cash
        cash = available_cash(db, config)
        need = (signal.position_size_usdt or 0) * (1 + CASH_FEE_BUFFER)
        if need > cash + 1e-6:
            return RiskCheck(
                approved=False,
                reason=f"Insufficient virtual cash: position {need:.2f} > available {cash:.2f}",
                current_equity=equity,
                open_positions=open_count,
                aggregate_risk_usdt=aggregate_risk,
                max_risk_per_trade=max_risk_per_trade,
                signal_risk_usdt=signal.risk_usdt,
            )

        # Check 4: Minimum R:R
        if stop_based and signal.planned_rr < config.min_reward_risk_ratio:
            return RiskCheck(
                approved=False,
                reason=f"R:R {signal.planned_rr:.2f} < minimum {config.min_reward_risk_ratio:.2f}",
                current_equity=equity,
                open_positions=open_count,
                aggregate_risk_usdt=aggregate_risk,
                max_risk_per_trade=max_risk_per_trade,
                signal_risk_usdt=signal.risk_usdt,
            )

        # Check 5: No averaging down (same symbol + direction already open)
        for trade in open_trades:
            if trade.symbol == signal.symbol and trade.direction == signal.direction:
                return RiskCheck(
                    approved=False,
                    reason=f"Already have an open {signal.direction} position on {signal.symbol}",
                    current_equity=equity,
                    open_positions=open_count,
                    aggregate_risk_usdt=aggregate_risk,
                    max_risk_per_trade=max_risk_per_trade,
                    signal_risk_usdt=signal.risk_usdt,
                )

        return RiskCheck(
            approved=True,
            reason="All risk checks passed",
            current_equity=equity,
            open_positions=open_count,
            aggregate_risk_usdt=aggregate_risk,
            max_risk_per_trade=max_risk_per_trade,
            signal_risk_usdt=signal.risk_usdt,
        )

    finally:
        db.close()


def available_cash(db: Session, config: StrategyConfig) -> float:
    """Virtual cash: initial equity + realized net PnL - (notional + entry fee) of open trades,
    over the trades of the active ledger."""
    trades = ledger_trades(db.query(PaperTrade), config)
    realized = sum(t.net_pnl or 0.0 for t in trades.filter(PaperTrade.status.like("CLOSED_%")).all())
    committed = sum(t.notional_usdt + (t.entry_fee or 0.0)
                    for t in trades.filter(PaperTrade.status == "OPEN").all())
    return config.paper_equity + realized - committed


def update_portfolio_snapshot(db: Session, config: StrategyConfig, now: datetime | None = None):
    """Create a portfolio snapshot with open positions marked to market (see app.strategy.marks).

    equity = initial + realized net PnL + unrealized PnL. If any open position has no mark,
    its unrealized PnL is unknown: the snapshot uses 0 for it and records the symbols in
    the log, so the API can report the mark as unavailable.
    """
    from app.strategy.marks import accrued_funding, mark_price, unrealized_pnl

    now = now or datetime.now(timezone.utc)
    open_trades = ledger_trades(db.query(PaperTrade), config).filter(PaperTrade.status == "OPEN").all()
    closed_trades = (
        ledger_trades(db.query(PaperTrade), config)
        .filter(PaperTrade.status.like("CLOSED_%"))
        .all()
    )

    realized_pnl = sum(t.net_pnl or 0.0 for t in closed_trades)
    win_count = sum(1 for t in closed_trades if (t.net_pnl or 0) > 0)
    loss_count = sum(1 for t in closed_trades if (t.net_pnl or 0) <= 0)

    unrealized = 0.0
    unmarked = []
    for t in open_trades:
        u = unrealized_pnl(t, mark_price(db, t.symbol, now))
        if u is None:
            unmarked.append(t.symbol)
        else:
            unrealized += u + accrued_funding(db, t, now)
    if unmarked:
        logger.warning("Open positions without a mark price", symbols=unmarked)

    equity = config.paper_equity + realized_pnl + unrealized
    cash = config.paper_equity + realized_pnl - sum(
        t.notional_usdt + (t.entry_fee or 0.0) for t in open_trades)
    aggregate_risk = calculate_aggregate_risk(open_trades, db)

    prev = get_current_portfolio(db, config)
    peak = max(equity, prev.peak_equity if prev else config.paper_equity)
    drawdown_pct = ((peak - equity) / peak * 100) if peak > 0 else 0

    snapshot = PortfolioState(
        equity=round(equity, 2),
        cash=round(cash, 2),
        unrealized_pnl=round(unrealized, 2),
        realized_pnl=round(realized_pnl, 2),
        open_positions=len(open_trades),
        total_trades=len(closed_trades),
        win_count=win_count,
        loss_count=loss_count,
        max_drawdown_pct=round(drawdown_pct, 4),
        peak_equity=round(peak, 2),
        aggregate_risk_usdt=aggregate_risk,
    )
    db.add(snapshot)
    db.commit()
    return snapshot
