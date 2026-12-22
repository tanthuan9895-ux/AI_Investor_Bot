"""SQLAlchemy models — Phase 1 + Phase 2 + Phase 3 + Phase 4 + Phase 5."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database.database import Base


# ── Phase 1: System tables ───────────────────────────────


MARKET_SPOT = "SPOT"
MARKET_PERP = "USDM_PERP"   # Binance USD-M perpetual futures (used to simulate SHORT trades)
MARKETS = (MARKET_SPOT, MARKET_PERP)

# Strategy version roles: versions the owner runs vs. experiment-only candidates.
ROLE_OWNER = "LIVE"
ROLE_CANDIDATE = "CANDIDATE"


class SystemEvent(Base):
    """Audit log for system-level events (startup, backup, errors)."""

    __tablename__ = "system_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    source: Mapped[str] = mapped_column(String(100), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class SchedulerJobRun(Base):
    """Last success / failure of each scheduler job (one row per job id)."""

    __tablename__ = "scheduler_job_runs"

    job_id: Mapped[str] = mapped_column(String(50), primary_key=True)
    last_success_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_failure_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class HealthCheck(Base):
    """Periodic health-check snapshots."""

    __tablename__ = "health_checks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    service: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    cpu_percent: Mapped[float | None] = mapped_column(Float, nullable=True)
    memory_mb: Mapped[float | None] = mapped_column(Float, nullable=True)
    disk_percent: Mapped[float | None] = mapped_column(Float, nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    checked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ── Phase 2: Market data tables ──────────────────────────


class OHLCVCandle(Base):
    """OHLCV candle data from Binance."""

    __tablename__ = "ohlcv_candles"
    __table_args__ = (
        UniqueConstraint("symbol", "timeframe", "open_time", name="uq_candle"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    timeframe: Mapped[str] = mapped_column(String(5), nullable=False, index=True)
    open_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    close_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    open: Mapped[float] = mapped_column(Float, nullable=False)
    high: Mapped[float] = mapped_column(Float, nullable=False)
    low: Mapped[float] = mapped_column(Float, nullable=False)
    close: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[float] = mapped_column(Float, nullable=False)
    quote_volume: Mapped[float] = mapped_column(Float, nullable=False)
    trades_count: Mapped[int] = mapped_column(Integer, nullable=False)
    # False while the candle is still forming (close_time in the future at collection time).
    # Analytics, indicators, signals and backtests must only use closed candles.
    is_closed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Indicator(Base):
    """Computed technical indicators tied to a candle."""

    __tablename__ = "indicators"
    __table_args__ = (
        UniqueConstraint("symbol", "timeframe", "open_time", name="uq_indicator"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    timeframe: Mapped[str] = mapped_column(String(5), nullable=False, index=True)
    open_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)

    ema_20: Mapped[float | None] = mapped_column(Float, nullable=True)
    ema_50: Mapped[float | None] = mapped_column(Float, nullable=True)
    ema_200: Mapped[float | None] = mapped_column(Float, nullable=True)
    rsi_14: Mapped[float | None] = mapped_column(Float, nullable=True)
    macd_line: Mapped[float | None] = mapped_column(Float, nullable=True)
    macd_signal: Mapped[float | None] = mapped_column(Float, nullable=True)
    macd_histogram: Mapped[float | None] = mapped_column(Float, nullable=True)
    atr_14: Mapped[float | None] = mapped_column(Float, nullable=True)
    atr_percent: Mapped[float | None] = mapped_column(Float, nullable=True)
    volume_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class DataFreshness(Base):
    """Tracks the latest candle collected per symbol/timeframe for staleness checks."""

    __tablename__ = "data_freshness"
    __table_args__ = (
        UniqueConstraint("symbol", "timeframe", name="uq_freshness"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False)
    timeframe: Mapped[str] = mapped_column(String(5), nullable=False)
    latest_open_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # open_time of the newest *closed* candle — freshness for signal generation is based on this
    latest_closed_open_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    candle_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_collected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    gap_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    duplicate_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


# ── Phase 3: Strategy, Signals, Paper Trading ────────────


class StrategyConfig(Base):
    """Versioned strategy configuration. Every change creates a new row.

    role LIVE: versions the owner runs (at most the active one trades on paper).
    role CANDIDATE: created by the experiment runner for backtests only. The database
    refuses an active candidate: no code path can switch the bot to a candidate.
    """

    __tablename__ = "strategy_configs"
    __table_args__ = (
        CheckConstraint("NOT (role = 'CANDIDATE' AND is_active)", name="ck_candidate_never_active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Risk parameters
    paper_equity: Mapped[float] = mapped_column(Float, nullable=False, default=10000.0)
    risk_per_trade_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    max_concurrent_positions: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    min_reward_risk_ratio: Mapped[float] = mapped_column(Float, nullable=False, default=2.0)
    # Spot markets cannot short without margin. SHORT signals are still scored and stored
    # for analysis, but are NOT_ACTIONABLE unless this is explicitly enabled.
    allow_short: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )

    # Trade-plan rules (defaults = the original v1 rules)
    stop_atr_multiplier: Mapped[float] = mapped_column(Float, nullable=False, default=1.5,
                                                       server_default="1.5")
    stop_atr_timeframe: Mapped[str] = mapped_column(String(4), nullable=False, default="1h",
                                                    server_default="1h")
    min_volume_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)  # 1h volume filter
    # notional cap per trade, % of equity (None = no cap); owner decision 2026-12-21: 25
    max_position_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    # no new entry on a symbol for N hours after its previous trade exited (None = off)
    cooldown_hours: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # time stop: close at market after N hours in the trade (None = off)
    max_hold_hours: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # PULLBACK = trend + pullback engine (v1-v4); SMA_TREND = daily SMA trend, long-only spot,
    # vol-targeted size, exit on a daily close below the SMA (app.strategy.sma_trend)
    strategy_type: Mapped[str] = mapped_column(String(20), nullable=False, default="PULLBACK",
                                               server_default="PULLBACK")
    sma_length: Mapped[int | None] = mapped_column(Integer, nullable=True)
    vol_target_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    # SMA_TREND short add-on (RS-1): FAILED_RALLY or NULL; BTC regime SMA, target in R, max days
    short_module: Mapped[str | None] = mapped_column(String(30), nullable=True)
    regime_sma_length: Mapped[int | None] = mapped_column(Integer, nullable=True)
    short_target_r: Mapped[float | None] = mapped_column(Float, nullable=True)
    short_max_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Separate paper ledger: when set, this version's equity, cash and peak count only trades
    # entered at/after this time, starting from paper_equity (NULL = whole history)
    ledger_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    role: Mapped[str] = mapped_column(String(12), nullable=False, default="LIVE",
                                      server_default="LIVE")
    parent_version: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Fee assumptions
    maker_fee_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.1)
    taker_fee_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.1)
    slippage_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.05)

    # Signal score thresholds
    reject_below: Mapped[float] = mapped_column(Float, nullable=False, default=40.0)
    watchlist_below: Mapped[float] = mapped_column(Float, nullable=False, default=60.0)
    strong_above: Mapped[float] = mapped_column(Float, nullable=False, default=80.0)

    # Score weights (must sum to 100)
    weight_trend: Mapped[float] = mapped_column(Float, nullable=False, default=25.0)
    weight_pullback: Mapped[float] = mapped_column(Float, nullable=False, default=25.0)
    weight_momentum: Mapped[float] = mapped_column(Float, nullable=False, default=20.0)
    weight_volume: Mapped[float] = mapped_column(Float, nullable=False, default=15.0)
    weight_rr: Mapped[float] = mapped_column(Float, nullable=False, default=15.0)

    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Signal(Base):
    """Trade signal proposal generated by the strategy engine."""

    __tablename__ = "signals"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    signal_uid: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    strategy_version: Mapped[int] = mapped_column(Integer, nullable=False)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    direction: Mapped[str] = mapped_column(String(10), nullable=False)  # LONG / SHORT

    # Signal classification
    status: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    # REJECT / WATCHLIST / TRADE_PROPOSAL / STRONG_PROPOSAL

    # Score breakdown
    score_total: Mapped[float] = mapped_column(Float, nullable=False)
    score_trend: Mapped[float] = mapped_column(Float, nullable=False)
    score_pullback: Mapped[float] = mapped_column(Float, nullable=False)
    score_momentum: Mapped[float] = mapped_column(Float, nullable=False)
    score_volume: Mapped[float] = mapped_column(Float, nullable=False)
    score_rr: Mapped[float] = mapped_column(Float, nullable=False)

    # Trade plan
    entry_price: Mapped[float] = mapped_column(Float, nullable=False)
    # NULL for SMA_TREND (no stop/target: exits on the daily SMA signal)
    stop_loss: Mapped[float | None] = mapped_column(Float, nullable=True)
    take_profit: Mapped[float | None] = mapped_column(Float, nullable=True)
    position_size_usdt: Mapped[float] = mapped_column(Float, nullable=False)
    position_size_qty: Mapped[float] = mapped_column(Float, nullable=False)
    planned_rr: Mapped[float] = mapped_column(Float, nullable=False)
    risk_usdt: Mapped[float] = mapped_column(Float, nullable=False)

    # Multi-timeframe context snapshot
    trend_1d: Mapped[str | None] = mapped_column(String(20), nullable=True)  # UP/DOWN/NEUTRAL
    trend_4h: Mapped[str | None] = mapped_column(String(20), nullable=True)
    setup_description: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Approval
    approval_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING"
    )
    # PENDING        — actionable proposal awaiting a human decision
    # APPROVED       — approved and executed as a paper trade
    # REJECTED       — rejected by the user or by the risk check
    # EXPIRED        — not decided before expires_at
    # NOT_ACTIONABLE — never approvable (REJECT/WATCHLIST score, or SHORT on Spot)
    approved_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    approval_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Candle reference (the candle that triggered this signal)
    trigger_timeframe: Mapped[str] = mapped_column(String(5), nullable=False)
    trigger_open_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PaperTrade(Base):
    """Paper-traded position — simulated execution with fees and slippage."""

    __tablename__ = "paper_trades"
    __table_args__ = (
        # One paper trade per signal — database-level guard against duplicate execution
        UniqueConstraint("signal_uid", name="uq_paper_trade_signal_uid"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    trade_uid: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    signal_uid: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    strategy_version: Mapped[int] = mapped_column(Integer, nullable=False)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    direction: Mapped[str] = mapped_column(String(10), nullable=False)

    # Status
    status: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    # OPEN / CLOSED_TP / CLOSED_SL / CLOSED_MANUAL / CLOSED_EXPIRED / CLOSED_TIME / CLOSED_SIGNAL

    # Entry
    planned_entry: Mapped[float] = mapped_column(Float, nullable=False)
    actual_entry: Mapped[float] = mapped_column(Float, nullable=False)
    entry_slippage: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    entry_fee: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    entry_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    order_type: Mapped[str] = mapped_column(String(10), nullable=False, default="MARKET")

    # Position
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    notional_usdt: Mapped[float] = mapped_column(Float, nullable=False)

    # Stop-loss and take-profit
    # NULL for SMA_TREND (no stop/target: exits on the daily SMA signal)
    stop_loss: Mapped[float | None] = mapped_column(Float, nullable=True)
    take_profit: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Exit (filled when closed)
    exit_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_slippage: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_fee: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    exit_reason: Mapped[str | None] = mapped_column(String(30), nullable=True)

    # PnL (all computed deterministically)
    gross_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_fees: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_pnl_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    realized_rr: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Step 4: cost-engine execution (gross at mid; net = gross - all costs)
    requested_quantity: Mapped[float | None] = mapped_column(Float, nullable=True)
    entry_order_uid: Mapped[str | None] = mapped_column(String(64), nullable=True)
    exit_order_uid: Mapped[str | None] = mapped_column(String(64), nullable=True)
    entry_mid: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_mid: Mapped[float | None] = mapped_column(Float, nullable=True)
    entry_spread_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    entry_slippage_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    entry_impact_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_spread_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_slippage_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_impact_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_costs: Mapped[float | None] = mapped_column(Float, nullable=True)
    planned_risk_usdt: Mapped[float | None] = mapped_column(Float, nullable=True)
    cost_assumption_set_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("cost_assumption_sets.id"), nullable=True
    )

    # Market the position is simulated on: SPOT (LONG) or USDM_PERP (SHORT, 1x, no leverage).
    # Perp trades: gross PnL is measured on spot reference prices (signals, stops and targets
    # are spot levels), the perp book gives spread/slippage shape, perp fees apply, and
    # funding_pnl (+ received / - paid) is added: net = gross - total_costs + funding_pnl.
    market: Mapped[str] = mapped_column(String(12), nullable=False, default=MARKET_SPOT,
                                        server_default=MARKET_SPOT)
    funding_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    funding_events: Mapped[int | None] = mapped_column(Integer, nullable=True)
    entry_basis_bps: Mapped[float | None] = mapped_column(Float, nullable=True)  # perp mid vs spot mid
    exit_basis_bps: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Duration
    hold_duration_hours: Mapped[float | None] = mapped_column(Float, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class PortfolioState(Base):
    """Point-in-time snapshot of the paper portfolio."""

    __tablename__ = "portfolio_states"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    equity: Mapped[float] = mapped_column(Float, nullable=False)
    cash: Mapped[float] = mapped_column(Float, nullable=False)
    unrealized_pnl: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    realized_pnl: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    open_positions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_trades: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    win_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    loss_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_drawdown_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    peak_equity: Mapped[float] = mapped_column(Float, nullable=False)
    aggregate_risk_usdt: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    snapshot_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ── Phase 4: Learning Engine & Decision Replay ──────────


class FeatureSnapshot(Base):
    """Indicator/market snapshot captured at signal creation time. No look-ahead."""

    __tablename__ = "feature_snapshots"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    signal_uid: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False)
    strategy_version: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    # 1D indicators at signal time
    d1_close: Mapped[float | None] = mapped_column(Float, nullable=True)
    d1_ema_20: Mapped[float | None] = mapped_column(Float, nullable=True)
    d1_ema_50: Mapped[float | None] = mapped_column(Float, nullable=True)
    d1_ema_200: Mapped[float | None] = mapped_column(Float, nullable=True)
    d1_rsi: Mapped[float | None] = mapped_column(Float, nullable=True)
    d1_atr: Mapped[float | None] = mapped_column(Float, nullable=True)

    # 4H indicators at signal time
    h4_close: Mapped[float | None] = mapped_column(Float, nullable=True)
    h4_ema_20: Mapped[float | None] = mapped_column(Float, nullable=True)
    h4_ema_50: Mapped[float | None] = mapped_column(Float, nullable=True)
    h4_rsi: Mapped[float | None] = mapped_column(Float, nullable=True)
    h4_atr: Mapped[float | None] = mapped_column(Float, nullable=True)
    h4_volume_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)

    # 1H indicators at signal time
    h1_close: Mapped[float | None] = mapped_column(Float, nullable=True)
    h1_ema_20: Mapped[float | None] = mapped_column(Float, nullable=True)
    h1_macd_hist: Mapped[float | None] = mapped_column(Float, nullable=True)
    h1_rsi: Mapped[float | None] = mapped_column(Float, nullable=True)
    h1_volume_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Market regime at signal time
    market_regime: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # UPTREND / DOWNTREND / SIDEWAYS / HIGH_VOL / LOW_VOL

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class TradeOutcome(Base):
    """
    Outcome record for all signal populations:
    - EXECUTED: actual paper trade results
    - WATCHLIST: hypothetical outcome (what would have happened)
    - REJECTED: hypothetical outcome + rejection reason
    Never mix hypothetical with actual PnL.
    """

    __tablename__ = "trade_outcomes"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    signal_uid: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    trade_uid: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    population: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    # EXECUTED / WATCHLIST / REJECTED

    direction: Mapped[str] = mapped_column(String(10), nullable=False)
    strategy_version: Mapped[int] = mapped_column(Integer, nullable=False)

    # Entry/exit (actual for EXECUTED, hypothetical for WATCHLIST/REJECTED)
    entry_price: Mapped[float] = mapped_column(Float, nullable=False)
    exit_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    # NULL for SMA_TREND (no stop/target: exits on the daily SMA signal)
    stop_loss: Mapped[float | None] = mapped_column(Float, nullable=True)
    take_profit: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Outcome
    exit_reason: Mapped[str | None] = mapped_column(String(30), nullable=True)
    gross_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_fees: Mapped[float | None] = mapped_column(Float, nullable=True)
    r_multiple: Mapped[float | None] = mapped_column(Float, nullable=True)
    hold_duration_hours: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Context
    market_regime: Mapped[str | None] = mapped_column(String(20), nullable=True)
    setup_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Score at signal time
    score_total: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_trend: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_pullback: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_momentum: Mapped[float | None] = mapped_column(Float, nullable=True)
    score_volume: Mapped[float | None] = mapped_column(Float, nullable=True)

    is_hypothetical: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class LearningRun(Base):
    """Record of each daily learning engine execution."""

    __tablename__ = "learning_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_type: Mapped[str] = mapped_column(String(20), nullable=False)
    # DAILY / WEEKLY / MONTHLY
    run_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    # RUNNING / COMPLETED / FAILED

    # Summary metrics at time of run
    total_closed_trades: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    win_rate: Mapped[float | None] = mapped_column(Float, nullable=True)
    profit_factor: Mapped[float | None] = mapped_column(Float, nullable=True)
    expectancy_r: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_drawdown_pct: Mapped[float | None] = mapped_column(Float, nullable=True)

    insights_generated: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    proposals_generated: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    report_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class LearningInsight(Base):
    """Evidence-backed observation from the learning engine."""

    __tablename__ = "learning_insights"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    # REGIME / ENTRY_QUALITY / TIMING / EXIT / VOLUME / PATTERN

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    evidence: Mapped[str] = mapped_column(Text, nullable=False)

    # Grouping context
    symbol: Mapped[str | None] = mapped_column(String(20), nullable=True)
    setup_type: Mapped[str | None] = mapped_column(String(50), nullable=True)
    market_regime: Mapped[str | None] = mapped_column(String(20), nullable=True)

    # Evidence strength
    sample_size: Mapped[int] = mapped_column(Integer, nullable=False)
    confidence: Mapped[str] = mapped_column(String(20), nullable=False)
    # LOW (n<10) / MEDIUM (10-30) / HIGH (30+) — NOT statistical significance

    metric_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    metric_name: Mapped[str | None] = mapped_column(String(50), nullable=True)
    # Step 5: structured evidence for cost (and other) findings
    details: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    period_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    limitations: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class StrategyProposal(Base):
    """
    Proposed strategy experiment from the learning engine.
    Cannot modify the active strategy — requires explicit user approval.
    """

    __tablename__ = "strategy_proposals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    rationale: Mapped[str] = mapped_column(Text, nullable=False)

    # What to change
    change_type: Mapped[str] = mapped_column(String(30), nullable=False)
    # FILTER / THRESHOLD / WEIGHT / PARAMETER / NEW_RULE
    proposed_change: Mapped[str] = mapped_column(Text, nullable=False)

    # Evidence
    supporting_insights: Mapped[str | None] = mapped_column(Text, nullable=True)
    sample_size: Mapped[int] = mapped_column(Integer, nullable=False)
    # Step 5: every recommendation carries its evidence and how to validate it
    evidence: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    symbols: Mapped[str | None] = mapped_column(String(100), nullable=True)
    period_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    limitations: Mapped[str | None] = mapped_column(Text, nullable=True)
    confidence: Mapped[str | None] = mapped_column(String(20), nullable=True)
    validation_experiment: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Machine-runnable experiment: {"overrides": {param: value}} over whitelisted strategy
    # parameters (app.learning.experiments.ALLOWED_OVERRIDES). Proposals with a spec are
    # AUTO_APPROVED for backtest experiments only; adopting a strategy always needs the owner.
    experiment_spec: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    # Approval
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    # PENDING / AUTO_APPROVED / TESTING / VALIDATED / DISCARDED / INCONCLUSIVE /
    # APPROVED / REJECTED / PROMOTED
    reviewed_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ── Phase 5: Quality Gate, Backtest, Forward Paper ───────


class BacktestRun(Base):
    """Record of a historical backtest execution."""

    __tablename__ = "backtest_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    strategy_version: Mapped[int] = mapped_column(Integer, nullable=False)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)  # RUNNING / COMPLETED / FAILED

    # Date range
    start_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    data_split: Mapped[str] = mapped_column(String(20), nullable=False)
    # IN_SAMPLE / OUT_OF_SAMPLE / WALK_FORWARD

    # Results
    total_trades: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    win_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    loss_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    win_rate: Mapped[float | None] = mapped_column(Float, nullable=True)
    profit_factor: Mapped[float | None] = mapped_column(Float, nullable=True)
    expectancy_r: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_drawdown_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_fees: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Step 3: cost-engine results (primary scenario) + full per-scenario report
    gross_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_costs: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_return_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    cost_scenario: Mapped[str | None] = mapped_column(String(20), nullable=True)
    cost_report: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    # Assumptions
    fee_model: Mapped[str | None] = mapped_column(String(50), nullable=True)
    slippage_model: Mapped[str | None] = mapped_column(String(50), nullable=True)
    intrabar_assumption: Mapped[str] = mapped_column(
        String(30), nullable=False, default="SL_FIRST"
    )

    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class WalkForwardWindow(Base):
    """Individual window result in a walk-forward test."""

    __tablename__ = "walk_forward_windows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    backtest_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    window_index: Mapped[int] = mapped_column(Integer, nullable=False)

    train_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    train_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    test_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    test_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    train_trades: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    test_trades: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    train_pf: Mapped[float | None] = mapped_column(Float, nullable=True)
    test_pf: Mapped[float | None] = mapped_column(Float, nullable=True)
    train_expectancy: Mapped[float | None] = mapped_column(Float, nullable=True)
    test_expectancy: Mapped[float | None] = mapped_column(Float, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class SystemValidationCheck(Base):
    """Individual system validation check result."""

    __tablename__ = "system_validation_checks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    gate_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(30), nullable=False)
    # DATA_INTEGRITY / RISK_CONTROLS / IDEMPOTENCY / RECOVERY / AUDITABILITY / SOFTWARE
    check_name: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(String(15), nullable=False)  # PASS / FAIL / SKIP
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    checked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class QualityGateReport(Base):
    """
    Quality Gate evaluation report.
    Two independent tracks: System Validation + Trading Performance.
    Status: PASS / FAIL / INCONCLUSIVE.
    No automatic transition to LIVE — explicit user approval required.
    """

    __tablename__ = "quality_gate_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    strategy_version: Mapped[int] = mapped_column(Integer, nullable=False)

    overall_status: Mapped[str] = mapped_column(String(15), nullable=False)
    # PASS / FAIL / INCONCLUSIVE

    # Track 1: System Validation
    system_status: Mapped[str] = mapped_column(String(15), nullable=False)
    system_checks_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    system_checks_passed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    system_checks_failed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Track 2: Trading Performance
    trading_status: Mapped[str] = mapped_column(String(15), nullable=False)
    closed_trades: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    profit_factor: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_drawdown_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    expectancy_r: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    win_rate: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Evidence coverage
    forward_paper_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    regimes_covered: Mapped[str | None] = mapped_column(Text, nullable=True)
    backtest_ids: Mapped[str | None] = mapped_column(Text, nullable=True)
    sample_sufficient: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # Human review
    reviewed_by: Mapped[str | None] = mapped_column(String(50), nullable=True)
    review_decision: Mapped[str | None] = mapped_column(String(30), nullable=True)
    # CONTINUE_PAPER / CONSIDER_LIVE / REJECT
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    report_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class ForwardPaperStatus(Base):
    """Daily snapshot of forward paper trading progress."""

    __tablename__ = "forward_paper_status"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    strategy_version: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    days_running: Mapped[int] = mapped_column(Integer, nullable=False)
    total_trades: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    win_rate: Mapped[float | None] = mapped_column(Float, nullable=True)
    profit_factor: Mapped[float | None] = mapped_column(Float, nullable=True)
    expectancy_r: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_pnl: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_drawdown_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    current_equity: Mapped[float | None] = mapped_column(Float, nullable=True)

    regimes_seen: Mapped[str | None] = mapped_column(Text, nullable=True)
    current_regime: Mapped[str | None] = mapped_column(String(30), nullable=True)

    data_gaps: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    system_uptime_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    signals_generated: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    signals_expired: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


# ── Step 2: Trading Cost Engine ──────────────────────────
# See docs/architecture/TRADING_COST_ENGINE.md. Money/price columns are NUMERIC.


class FeeSchedule(Base):
    """CONFIGURED fee rates. Versioned by effective_from/effective_to; never edited in place."""

    __tablename__ = "fee_schedules"
    __table_args__ = (
        UniqueConstraint("market", "symbol", "account_tier", "effective_from", name="uq_fee_schedule"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    market: Mapped[str] = mapped_column(String(12), nullable=False, default=MARKET_SPOT,
                                        server_default=MARKET_SPOT)
    symbol: Mapped[str | None] = mapped_column(String(20), nullable=True)  # NULL = all symbols
    account_tier: Mapped[str] = mapped_column(String(20), nullable=False, default="REGULAR")
    maker_rate: Mapped[Decimal] = mapped_column(Numeric(12, 8), nullable=False)
    taker_rate: Mapped[Decimal] = mapped_column(Numeric(12, 8), nullable=False)
    bnb_discount_rate: Mapped[Decimal] = mapped_column(Numeric(6, 4), nullable=False, default=0)
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    effective_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    is_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class CostAssumptionSet(Base):
    """Immutable, versioned cost scenario parameters (params_hash guards against edits)."""

    __tablename__ = "cost_assumption_sets"
    __table_args__ = (UniqueConstraint("name", "version", name="uq_cost_assumption_set"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    scenario: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    params: Mapped[dict] = mapped_column(JSONB, nullable=False)
    params_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class MarketSnapshot(Base):
    """OBSERVED order book snapshot from Binance public data (top N levels)."""

    __tablename__ = "market_snapshots"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    market: Mapped[str] = mapped_column(String(12), nullable=False, default=MARKET_SPOT,
                                        server_default=MARKET_SPOT)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    source: Mapped[str] = mapped_column(String(40), nullable=False)
    best_bid: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    best_ask: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    bid_qty: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    ask_qty: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    mid: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    spread_bps: Mapped[Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    depth_limit: Mapped[int] = mapped_column(Integer, nullable=False)
    bids: Mapped[list] = mapped_column(JSONB, nullable=False)  # [[price, qty], ...] strings
    asks: Mapped[list] = mapped_column(JSONB, nullable=False)
    last_update_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    __table_args__ = (
        Index("ix_market_snapshots_market_symbol_observed", "market", "symbol", "observed_at"),
    )


class TradeCostRecord(Base):
    """One priced order leg (written by backtests/paper trading from Step 3/4 on)."""

    __tablename__ = "trade_cost_records"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    context: Mapped[str] = mapped_column(String(20), nullable=False, index=True)  # ESTIMATE/BACKTEST/PAPER
    ref_type: Mapped[str | None] = mapped_column(String(30), nullable=True)
    ref_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    leg: Mapped[str | None] = mapped_column(String(10), nullable=True)  # ENTRY / EXIT
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    side: Mapped[str] = mapped_column(String(4), nullable=False)
    order_type: Mapped[str] = mapped_column(String(10), nullable=False)
    liquidity: Mapped[str] = mapped_column(String(10), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    filled_qty: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    unfilled_qty: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    mid: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    touch: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    vwap: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    simulated_price: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    notional: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    fee_rate: Mapped[Decimal] = mapped_column(Numeric(12, 8), nullable=False)
    fee_asset: Mapped[str] = mapped_column(String(10), nullable=False)
    fee_amount_asset: Mapped[Decimal | None] = mapped_column(Numeric(28, 12), nullable=True)
    fee_quote: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    spread_quote: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    slippage_quote: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    impact_quote: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    total_cost_quote: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    provenance: Mapped[dict] = mapped_column(JSONB, nullable=False)
    warnings: Mapped[list] = mapped_column(JSONB, nullable=False)
    snapshot_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("market_snapshots.id"), nullable=True
    )
    assumption_set_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("cost_assumption_sets.id"), nullable=False
    )
    fee_schedule_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("fee_schedules.id"), nullable=False
    )
    priced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class PaperOrder(Base):
    """A SIMULATED order (never sent anywhere). Entry orders come from approved signals,
    exit orders from SL/TP/manual closes. Rejected orders are kept with their reason."""

    __tablename__ = "paper_orders"
    __table_args__ = (
        # at most one *filled* entry and one *filled* exit per signal; rejected attempts
        # (stale data, no book, ...) may be retried
        Index("uq_paper_order_filled", "signal_uid", "purpose", unique=True,
              postgresql_where=text("filled_qty > 0")),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    order_uid: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    signal_uid: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    trade_uid: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    purpose: Mapped[str] = mapped_column(String(10), nullable=False)  # ENTRY / EXIT
    exit_reason: Mapped[str | None] = mapped_column(String(30), nullable=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    market: Mapped[str] = mapped_column(String(12), nullable=False, default=MARKET_SPOT,
                                        server_default=MARKET_SPOT)
    side: Mapped[str] = mapped_column(String(4), nullable=False)
    order_type: Mapped[str] = mapped_column(String(10), nullable=False)  # MARKET / LIMIT
    time_in_force: Mapped[str] = mapped_column(String(5), nullable=False, default="IOC")
    limit_price: Mapped[Decimal | None] = mapped_column(Numeric(28, 12), nullable=True)
    requested_qty: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False)
    filled_qty: Mapped[Decimal] = mapped_column(Numeric(28, 12), nullable=False, default=0)
    avg_fill_price: Mapped[Decimal | None] = mapped_column(Numeric(28, 12), nullable=True)
    reference_price: Mapped[Decimal | None] = mapped_column(Numeric(28, 12), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, index=True)  # FILLED / PARTIALLY_FILLED / REJECTED
    reject_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    reject_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    market_data_source: Mapped[str | None] = mapped_column(String(40), nullable=True)
    snapshot_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("market_snapshots.id"), nullable=True
    )
    snapshot_age_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    assumption_set_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("cost_assumption_sets.id"), nullable=True
    )
    cost_record_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("trade_cost_records.id"), nullable=True
    )
    warnings: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class FundingRate(Base):
    """OBSERVED funding rate of a Binance USD-M perpetual (public /fapi/v1/fundingRate).

    At funding_time, a position of signed size q pays q * rate * mark_price (longs pay
    shorts when rate > 0). mark_price is empty in Binance's oldest records.
    """

    __tablename__ = "funding_rates"
    __table_args__ = (UniqueConstraint("symbol", "funding_time", name="uq_funding_rate"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    symbol: Mapped[str] = mapped_column(String(20), nullable=False)
    funding_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    funding_rate: Mapped[Decimal] = mapped_column(Numeric(18, 10), nullable=False)
    mark_price: Mapped[Decimal | None] = mapped_column(Numeric(28, 12), nullable=True)
    source: Mapped[str] = mapped_column(String(40), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class StrategyExperiment(Base):
    """Automatic backtest experiment: candidate version vs the active version.

    Development period: rolling walk-forward OOS on every symbol. Only a candidate that
    passes there is evaluated ONCE on the holdout (most recent days, never used before
    in that experiment). Verdicts never change the active strategy: a VALIDATED experiment
    only creates a STRATEGY_REWRITE proposal for the owner.
    """

    __tablename__ = "strategy_experiments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    proposal_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("strategy_proposals.id"), nullable=True, index=True)
    spec: Mapped[dict] = mapped_column(JSONB, nullable=False)
    spec_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    baseline_version: Mapped[int] = mapped_column(Integer, nullable=False)
    candidate_version: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="QUEUED", index=True)
    # QUEUED / RUNNING / COMPLETED / FAILED
    verdict: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # VALIDATED / REJECTED / INCONCLUSIVE
    reasons: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    dev_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    holdout_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    data_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    dev_results: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    holdout_results: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    experiments_tried: Mapped[int | None] = mapped_column(Integer, nullable=True)  # multiple testing
    rewrite_proposal_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
