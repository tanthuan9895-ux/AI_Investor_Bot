"""
Scheduler for periodic data collection, indicator computation,
strategy scanning, paper trade exit checks, and learning engine.

Schedule:
- 1h candles: every 5 minutes
- 4h candles: every 15 minutes
- 1d candles: every 1 hour
- Indicators: recompute after each collection cycle
- Strategy scan: every 10 minutes
- Trade exit check: every 5 minutes
- Daily learning: 01:00 Asia/Ho_Chi_Minh
- Weekly learning: Sunday 02:00 Asia/Ho_Chi_Minh
- Monthly learning: 1st of month 03:00 Asia/Ho_Chi_Minh
- Outcome processing: every 30 minutes
- Order book snapshots (cost engine): every 5 minutes
"""


from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

import structlog

from app.collector.collector_service import CollectorService, SYMBOLS
from app.collector.indicator_engine import compute_indicators

logger = structlog.get_logger()

scheduler = AsyncIOScheduler(timezone="UTC")
_collector: CollectorService | None = None


def _get_collector() -> CollectorService:
    global _collector
    if _collector is None:
        _collector = CollectorService()
    return _collector


async def _collect_and_compute(symbol: str, timeframe: str):
    """Collect latest candles then recompute indicators."""
    collector = _get_collector()
    try:
        result = await collector.collect_latest(symbol, timeframe)
        logger.info("Scheduled collection done", **result)

        if result.get("stored", 0) > 0 or result.get("fetched", 0) > 0:
            ind_result = compute_indicators(symbol, timeframe)
            logger.info("Scheduled indicator update done", **ind_result)

    except Exception as e:
        logger.error(
            "Scheduled collection failed",
            symbol=symbol,
            timeframe=timeframe,
            error=str(e),
        )


async def collect_1h():
    for symbol in SYMBOLS:
        await _collect_and_compute(symbol, "1h")


async def collect_4h():
    for symbol in SYMBOLS:
        await _collect_and_compute(symbol, "4h")


async def collect_1d():
    for symbol in SYMBOLS:
        await _collect_and_compute(symbol, "1d")


async def run_strategy_scan():
    """Scan all symbols for new trade signals."""
    from app.strategy.strategy_engine import scan_all_symbols
    try:
        results = scan_all_symbols()
        for r in results:
            logger.info("Strategy scan result", **r)
    except Exception as e:
        logger.error("Strategy scan failed", error=str(e))


async def run_exit_check():
    """Check open paper trades against latest candles for SL/TP hits."""
    from app.strategy.paper_executor import check_open_trades_against_candles
    try:
        results = check_open_trades_against_candles()
        if results:
            logger.info("Exit check closed trades", count=len(results))
    except Exception as e:
        logger.error("Exit check failed", error=str(e))


async def run_outcome_processing():
    """Process pending trade outcomes for learning."""
    from app.learning.outcome_collector import process_all_pending_outcomes
    try:
        process_all_pending_outcomes()
    except Exception as e:
        logger.error("Outcome processing failed", error=str(e))


async def run_daily_learning():
    """Daily learning run at 01:00 Asia/Ho_Chi_Minh."""
    from app.learning.learning_engine import run_daily_learning
    try:
        result = run_daily_learning()
        logger.info("Daily learning complete", **{k: v for k, v in result.items() if k != "report"})
    except Exception as e:
        logger.error("Daily learning failed", error=str(e))


async def run_weekly_learning():
    """Weekly regime review."""
    from app.learning.learning_engine import run_weekly_learning
    try:
        result = run_weekly_learning()
        logger.info("Weekly learning complete", **{k: v for k, v in result.items() if k != "report"})
    except Exception as e:
        logger.error("Weekly learning failed", error=str(e))


async def run_monthly_learning():
    """Monthly strategy review."""
    from app.learning.learning_engine import run_monthly_learning
    try:
        result = run_monthly_learning()
        logger.info("Monthly learning complete", **{k: v for k, v in result.items() if k != "report"})
    except Exception as e:
        logger.error("Monthly learning failed", error=str(e))


async def run_forward_paper_snapshot():
    """Daily forward paper snapshot — after daily learning."""
    from app.quality_gate.forward_monitor import capture_daily_snapshot
    try:
        result = capture_daily_snapshot()
        if result.get("alerts"):
            logger.warning("Forward paper alerts", alerts=result["alerts"])
        else:
            logger.info("Forward paper snapshot captured")
    except Exception as e:
        logger.error("Forward paper snapshot failed", error=str(e))


async def run_signal_expiry():
    """Mark PENDING proposals past their expiry as EXPIRED."""
    from app.strategy.approval_service import expire_stale_signals
    try:
        expire_stale_signals()
    except Exception as e:
        logger.error("Signal expiry failed", error=str(e))


async def run_cost_snapshots():
    """Capture public order book snapshots for the cost engine (read-only market data)."""
    from app.costs.service import capture_all_snapshots
    from app.database.database import SessionLocal
    db = SessionLocal()
    try:
        result = await capture_all_snapshots(db, _get_collector().client)
        logger.info("Cost snapshots captured", **{k: v.get("spread_bps", v.get("error")) for k, v in result.items()})
    except Exception as e:
        logger.error("Cost snapshot capture failed", error=str(e))
    finally:
        db.close()


async def run_startup_history():
    """One-off at startup: backfill short histories, then (re)compute indicators."""
    from app.collector.indicator_engine import compute_all_indicators
    try:
        await _get_collector().ensure_history()
        compute_all_indicators()
        logger.info("Startup history check complete")
    except Exception as e:
        logger.error("Startup history check failed", error=str(e))


def start_scheduler():
    """Register all jobs and start the scheduler."""
    # One-off history/warm-up check right after startup
    scheduler.add_job(
        run_startup_history,
        id="startup_history",
        name="Startup history backfill + indicators",
        replace_existing=True,
        misfire_grace_time=None,
    )

    # Expire undecided proposals
    scheduler.add_job(
        run_signal_expiry,
        trigger=IntervalTrigger(minutes=5),
        id="signal_expiry",
        name="Expire undecided signals",
        replace_existing=True,
    )

    # Order book snapshots for the cost engine
    scheduler.add_job(
        run_cost_snapshots,
        trigger=IntervalTrigger(minutes=5),
        id="cost_snapshots",
        name="Order book snapshots (cost engine)",
        replace_existing=True,
    )

    # Data collection
    scheduler.add_job(
        collect_1h,
        trigger=IntervalTrigger(minutes=5),
        id="collect_1h",
        name="Collect 1H candles",
        replace_existing=True,
    )
    scheduler.add_job(
        collect_4h,
        trigger=IntervalTrigger(minutes=15),
        id="collect_4h",
        name="Collect 4H candles",
        replace_existing=True,
    )
    scheduler.add_job(
        collect_1d,
        trigger=IntervalTrigger(hours=1),
        id="collect_1d",
        name="Collect 1D candles",
        replace_existing=True,
    )

    # Strategy scanning (every 10 min — after data is fresh)
    scheduler.add_job(
        run_strategy_scan,
        trigger=IntervalTrigger(minutes=10),
        id="strategy_scan",
        name="Strategy signal scan",
        replace_existing=True,
    )

    # Paper trade exit check (every 5 min — catches SL/TP hits)
    scheduler.add_job(
        run_exit_check,
        trigger=IntervalTrigger(minutes=5),
        id="exit_check",
        name="Paper trade exit check",
        replace_existing=True,
    )

    # Outcome processing (every 30 min — feeds the learning engine)
    scheduler.add_job(
        run_outcome_processing,
        trigger=IntervalTrigger(minutes=30),
        id="outcome_processing",
        name="Process trade outcomes",
        replace_existing=True,
    )

    # Daily learning — 01:00 Asia/Ho_Chi_Minh (18:00 UTC)
    scheduler.add_job(
        run_daily_learning,
        trigger=CronTrigger(hour=18, minute=0, timezone="UTC"),
        id="daily_learning",
        name="Daily learning analysis",
        replace_existing=True,
    )

    # Weekly learning — Sunday 02:00 Asia/Ho_Chi_Minh (19:00 UTC Saturday)
    scheduler.add_job(
        run_weekly_learning,
        trigger=CronTrigger(day_of_week="sat", hour=19, minute=0, timezone="UTC"),
        id="weekly_learning",
        name="Weekly regime review",
        replace_existing=True,
    )

    # Monthly learning — 1st of month 03:00 Asia/Ho_Chi_Minh
    scheduler.add_job(
        run_monthly_learning,
        trigger=CronTrigger(day=1, hour=3, minute=0, timezone="Asia/Ho_Chi_Minh"),
        id="monthly_learning",
        name="Monthly strategy review",
        replace_existing=True,
    )

    # Forward paper snapshot — daily at 01:30 Asia/Ho_Chi_Minh (18:30 UTC, after learning)
    scheduler.add_job(
        run_forward_paper_snapshot,
        trigger=CronTrigger(hour=18, minute=30, timezone="UTC"),
        id="forward_paper_snapshot",
        name="Forward paper daily snapshot",
        replace_existing=True,
    )

    scheduler.start()
    logger.info(
        "Scheduler started",
        jobs=[
            "1h/5min", "4h/15min", "1d/1h",
            "scan/10min", "exits/5min", "outcomes/30min",
            "daily@01:00", "weekly@Sun02:00", "monthly@1st03:00",
            "forward@01:30", "expiry/5min", "startup_history", "snapshots/5min",
        ],
    )


async def stop_scheduler():
    """Gracefully shutdown the scheduler (called from the async lifespan)."""
    global _collector
    if scheduler.running:
        scheduler.shutdown(wait=False)
    if _collector:
        await _collector.close()
        _collector = None
    logger.info("Scheduler stopped")
