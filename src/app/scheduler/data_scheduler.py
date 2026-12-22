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


from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

import asyncio

import structlog

from app.collector.collector_service import CollectorService, SYMBOLS
from app.collector.indicator_engine import INCREMENTAL_LOOKBACK, compute_indicators

logger = structlog.get_logger()

# coalesce piled-up runs into one; allow a late run within 5 min; never overlap a job
JOB_DEFAULTS = {"coalesce": True, "max_instances": 1, "misfire_grace_time": 300}
scheduler = AsyncIOScheduler(timezone="UTC", job_defaults=JOB_DEFAULTS)
_collector: CollectorService | None = None


def _get_collector() -> CollectorService:
    global _collector
    if _collector is None:
        _collector = CollectorService()
    return _collector


async def _collect_and_compute(symbol: str, timeframe: str) -> bool:
    """Collect latest candles then recompute indicators. True when it worked."""
    collector = _get_collector()
    try:
        result = await collector.collect_latest(symbol, timeframe)
        logger.info("Scheduled collection done", **result)

        if result.get("stored", 0) > 0 or result.get("fetched", 0) > 0:
            # incremental and off the event loop (6 years of history per series)
            ind_result = await asyncio.to_thread(
                compute_indicators, symbol, timeframe, INCREMENTAL_LOOKBACK)
            logger.info("Scheduled indicator update done", **ind_result)
        return True

    except Exception as e:
        logger.error(
            "Scheduled collection failed",
            symbol=symbol,
            timeframe=timeframe,
            error=str(e),
        )
        return False


async def _collect_timeframe(timeframe: str) -> None:
    failed = [symbol for symbol in SYMBOLS if not await _collect_and_compute(symbol, timeframe)]
    if failed:
        _mark_failure(f"collect_{timeframe}", f"collection failed for {', '.join(failed)}")
    else:
        _mark_success(f"collect_{timeframe}")


async def collect_1h():
    await _collect_timeframe("1h")


async def collect_4h():
    await _collect_timeframe("4h")


async def collect_1d():
    await _collect_timeframe("1d")


# Last successful run of the interval jobs, in this process (reset when the API restarts).
LAST_SUCCESS: dict[str, datetime] = {}


def _record_run(job_id: str, ok: bool, error: str | None = None) -> None:
    """Upsert the job's last success/failure into scheduler_job_runs (bookkeeping only:
    a database problem here is logged and never breaks the job)."""
    from sqlalchemy.dialects.postgresql import insert
    from app.database.database import SessionLocal
    from app.database.models import SchedulerJobRun

    now = datetime.now(timezone.utc)
    values = ({"last_success_at": now} if ok
              else {"last_failure_at": now, "last_error": (error or "")[:2000]})
    db = SessionLocal()
    try:
        stmt = insert(SchedulerJobRun).values(job_id=job_id, updated_at=now, **values)
        db.execute(stmt.on_conflict_do_update(index_elements=["job_id"],
                                              set_={"updated_at": now, **values}))
        db.commit()
    except Exception as e:
        db.rollback()
        logger.warning("Could not record job run", job=job_id, error=str(e))
    finally:
        db.close()


def _mark_success(job_id: str) -> None:
    LAST_SUCCESS[job_id] = datetime.now(timezone.utc)
    _record_run(job_id, True)


def _mark_failure(job_id: str, error: str) -> None:
    _record_run(job_id, False, error)


async def run_strategy_scan():
    """Scan all symbols for new trade signals."""
    from app.strategy.strategy_engine import scan_all_symbols
    try:
        results = scan_all_symbols()
        for r in results:
            logger.info("Strategy scan result", **r)
        errors = [r for r in results if r.get("status") == "ERROR"]
        if errors:
            _mark_failure("strategy_scan", f"{len(errors)} symbol(s) errored")
        else:
            _mark_success("strategy_scan")
    except Exception as e:
        logger.error("Strategy scan failed", error=str(e))
        _mark_failure("strategy_scan", str(e))


async def run_exit_check():
    """Check open paper trades against latest candles for SL/TP hits.

    With open perp (SHORT) positions, funding rates are synced first, so a trade closed
    right after a funding event settles that event.
    """
    from app.strategy.paper_executor import check_open_trades_against_candles
    try:
        await _sync_funding_if_perp_open()
        results = check_open_trades_against_candles()
        if results:
            logger.info("Exit check closed trades", count=len(results))
        _mark_success("exit_check")
    except Exception as e:
        logger.error("Exit check failed", error=str(e))
        _mark_failure("exit_check", str(e))


async def run_auto_approval():
    """Submit the newest pending paper signal per symbol to the normal approval checks."""
    from app.strategy.auto_approval import auto_approve_pending
    try:
        await asyncio.to_thread(auto_approve_pending)
        _mark_success("auto_approval")
    except Exception as e:
        logger.error("Auto-approval failed", error=str(e))
        _mark_failure("auto_approval", str(e))


async def run_outcome_processing():
    """Process pending trade outcomes for learning."""
    from app.learning.outcome_collector import process_all_pending_outcomes
    try:
        process_all_pending_outcomes()
        _mark_success("outcome_processing")
    except Exception as e:
        logger.error("Outcome processing failed", error=str(e))
        _mark_failure("outcome_processing", str(e))


async def run_daily_learning():
    """Daily learning run at 01:00 Asia/Ho_Chi_Minh."""
    from app.learning.learning_engine import run_daily_learning
    try:
        result = run_daily_learning()
        logger.info("Daily learning complete", **{k: v for k, v in result.items() if k != "report"})
        _mark_success("daily_learning")
    except Exception as e:
        logger.error("Daily learning failed", error=str(e))
        _mark_failure("daily_learning", str(e))


async def run_weekly_learning():
    """Weekly regime review."""
    from app.learning.learning_engine import run_weekly_learning
    try:
        result = run_weekly_learning()
        logger.info("Weekly learning complete", **{k: v for k, v in result.items() if k != "report"})
        _mark_success("weekly_learning")
    except Exception as e:
        logger.error("Weekly learning failed", error=str(e))
        _mark_failure("weekly_learning", str(e))


async def run_monthly_learning():
    """Monthly strategy review."""
    from app.learning.learning_engine import run_monthly_learning
    try:
        result = run_monthly_learning()
        logger.info("Monthly learning complete", **{k: v for k, v in result.items() if k != "report"})
        _mark_success("monthly_learning")
    except Exception as e:
        logger.error("Monthly learning failed", error=str(e))
        _mark_failure("monthly_learning", str(e))


async def run_experiments():
    """Weekly: edge study, then auto-approved and pre-registered strategy experiments
    (backtests only, in worker threads so the API and the other jobs keep running).
    Never changes the active strategy."""
    from app.database.database import SessionLocal
    from app.database.models import SystemEvent
    from app.learning.edge_study import run_edge_study
    from app.learning.experiments import run_pending_experiments
    try:   # the baseline-free edge study first (independent of the experiments' outcome)
        await asyncio.to_thread(run_edge_study)
    except Exception as e:
        logger.error("Edge study failed", error=str(e))
    try:
        result = await asyncio.to_thread(run_pending_experiments)
        verdicts = [r.get("verdict") or r.get("error") for r in result["results"]]
        logger.info("Experiments run", ran=result["ran"], verdicts=verdicts)
        db = SessionLocal()
        try:  # the run itself is recorded, so a missed week is caught up at startup
            db.add(SystemEvent(event_type="experiments_run", source="scheduler",
                               message=f"ran {result['ran']}: {verdicts}"))
            db.commit()
        finally:
            db.close()
        _mark_success("experiments")
    except Exception as e:
        logger.error("Experiments run failed", error=str(e))
        _mark_failure("experiments", str(e))


async def run_forward_paper_snapshot():
    """Daily forward paper snapshot — after daily learning."""
    from app.quality_gate.forward_monitor import capture_daily_snapshot
    try:
        result = capture_daily_snapshot()
        if result.get("alerts"):
            logger.warning("Forward paper alerts", alerts=result["alerts"])
        else:
            logger.info("Forward paper snapshot captured")
        _mark_success("forward_paper_snapshot")
    except Exception as e:
        logger.error("Forward paper snapshot failed", error=str(e))
        _mark_failure("forward_paper_snapshot", str(e))


async def run_signal_expiry():
    """Mark PENDING proposals past their expiry as EXPIRED."""
    from app.strategy.approval_service import expire_stale_signals
    try:
        expire_stale_signals()
        _mark_success("signal_expiry")
    except Exception as e:
        logger.error("Signal expiry failed", error=str(e))
        _mark_failure("signal_expiry", str(e))


async def run_cost_snapshots():
    """Capture public order book snapshots for the cost engine (read-only market data)."""
    from app.costs.service import capture_all_snapshots
    from app.database.database import SessionLocal
    db = SessionLocal()
    try:
        result = await capture_all_snapshots(db, _get_collector().client)
        logger.info("Cost snapshots captured", **{k: v.get("spread_bps", v.get("error")) for k, v in result.items()})
        _mark_success("cost_snapshots")
    except Exception as e:
        logger.error("Cost snapshot capture failed", error=str(e))
        _mark_failure("cost_snapshots", str(e))
    finally:
        db.close()


async def _sync_funding_if_perp_open():
    from app.database.database import SessionLocal
    from app.database.models import MARKET_PERP, PaperTrade
    db = SessionLocal()
    try:
        if db.query(PaperTrade.id).filter_by(status="OPEN", market=MARKET_PERP).first():
            from app.costs.service import sync_all_funding_rates
            await sync_all_funding_rates(db, _get_collector().client)
    except Exception as e:  # never block exits on funding data; settlement flags gaps
        logger.error("Funding sync before exit check failed", error=str(e))
    finally:
        db.close()


async def run_funding_sync():
    """Store new public USD-M funding rates (first run backfills history; read-only data)."""
    from app.costs.service import sync_all_funding_rates
    from app.database.database import SessionLocal
    db = SessionLocal()
    try:
        result = await sync_all_funding_rates(db, _get_collector().client)
        logger.info("Funding rates synced", **{k: v.get("inserted", v.get("error")) for k, v in result.items()})
        _mark_success("funding_sync")
    except Exception as e:
        logger.error("Funding sync failed", error=str(e))
        _mark_failure("funding_sync", str(e))
    finally:
        db.close()


async def run_startup_history():
    """One-off at startup: backfill short histories, then (re)compute indicators."""
    from app.collector.indicator_engine import compute_all_indicators
    try:
        await _get_collector().ensure_history()
        # full recompute (fills gaps after downtime/backfills) in a worker thread: on the
        # event loop it blocked the API for ~6 minutes after every restart
        await asyncio.to_thread(compute_all_indicators)
        logger.info("Startup history check complete")
        _mark_success("startup_history")
    except Exception as e:
        logger.error("Startup history check failed", error=str(e))
        _mark_failure("startup_history", str(e))


# Restart behaviour
# ----------------
# Jobs live in memory (no persistent job store: it would add a table outside Alembic).
# To keep the cadence across restarts:
#  - every interval job runs shortly after startup instead of one full interval later,
#    staggered so that data is collected before it is used;
#  - cron jobs missed while the process was down are run once at startup ("catch-up"),
#    judged from the run records they leave in the database;
#  - job defaults coalesce piled-up runs into one and allow late runs within a grace time.
# (id, function, name, interval, first run after startup)
INTERVAL_JOBS = [
    ("cost_snapshots", "run_cost_snapshots", "Order book snapshots (cost engine)", timedelta(minutes=5), timedelta(seconds=10)),
    ("signal_expiry", "run_signal_expiry", "Expire undecided signals", timedelta(minutes=5), timedelta(seconds=20)),
    ("collect_1h", "collect_1h", "Collect 1H candles", timedelta(minutes=5), timedelta(seconds=30)),
    ("collect_4h", "collect_4h", "Collect 4H candles", timedelta(minutes=15), timedelta(seconds=60)),
    ("collect_1d", "collect_1d", "Collect 1D candles", timedelta(hours=1), timedelta(seconds=90)),
    ("funding_sync", "run_funding_sync", "Sync USD-M funding rates", timedelta(minutes=15), timedelta(seconds=105)),
    ("exit_check", "run_exit_check", "Paper trade exit check", timedelta(minutes=5), timedelta(seconds=120)),
    ("auto_approval", "run_auto_approval", "Auto-approve paper signals that pass all checks", timedelta(minutes=5), timedelta(seconds=165)),
    ("strategy_scan", "run_strategy_scan", "Strategy signal scan", timedelta(minutes=10), timedelta(seconds=150)),
    ("outcome_processing", "run_outcome_processing", "Process trade outcomes", timedelta(minutes=30), timedelta(seconds=180)),
]

# (id, function, name, trigger, how far back to look for a missed run)
CRON_JOBS = [
    # 01:00 Asia/Ho_Chi_Minh = 18:00 UTC
    ("daily_learning", "run_daily_learning", "Daily learning analysis",
     CronTrigger(hour=18, minute=0, timezone="UTC"), timedelta(days=2)),
    # Sunday 02:00 Asia/Ho_Chi_Minh = Saturday 19:00 UTC
    ("weekly_learning", "run_weekly_learning", "Weekly regime review",
     CronTrigger(day_of_week="sat", hour=19, minute=0, timezone="UTC"), timedelta(days=8)),
    ("monthly_learning", "run_monthly_learning", "Monthly strategy review",
     CronTrigger(day=1, hour=3, minute=0, timezone="Asia/Ho_Chi_Minh"), timedelta(days=32)),
    # 01:30 Asia/Ho_Chi_Minh = 18:30 UTC, after daily learning
    ("forward_paper_snapshot", "run_forward_paper_snapshot", "Forward paper daily snapshot",
     CronTrigger(hour=18, minute=30, timezone="UTC"), timedelta(days=2)),
    # Sunday 08:00 Asia/Ho_Chi_Minh = Sunday 01:00 UTC, after the weekly review
    ("experiments", "run_experiments", "Auto-approved strategy experiments (backtests only)",
     CronTrigger(day_of_week="sun", hour=1, minute=0, timezone="UTC"), timedelta(days=8)),
]

CATCHUP_DELAY = timedelta(minutes=4)  # after the first collection/scan cycle


def last_scheduled_fire(trigger, now: datetime, lookback: timedelta) -> datetime | None:
    """Most recent fire time of `trigger` at or before `now` (within `lookback`)."""
    t = trigger.get_next_fire_time(None, now - lookback)
    last = None
    while t is not None and t <= now:
        last = t
        t = trigger.get_next_fire_time(t, t + timedelta(seconds=1))
    return last


def is_missed(last_fire: datetime | None, last_run_at: datetime | None) -> bool:
    """A scheduled run was missed if it was due and nothing ran at or after that time."""
    if last_fire is None:
        return False
    if last_run_at is None:
        return True
    if last_run_at.tzinfo is None:
        last_run_at = last_run_at.replace(tzinfo=timezone.utc)
    return last_run_at < last_fire


def last_run_times() -> dict[str, datetime | None]:
    """When each cron job last ran, from the records it writes."""
    from sqlalchemy import func
    from app.database.database import SessionLocal
    from app.database.models import ForwardPaperStatus, LearningRun, SystemEvent

    db = SessionLocal()
    try:
        def learning(run_type):
            return db.query(func.max(LearningRun.started_at)).filter(
                LearningRun.run_type == run_type).scalar()
        return {
            "daily_learning": learning("DAILY"),
            "weekly_learning": learning("WEEKLY"),
            "monthly_learning": learning("MONTHLY"),
            "forward_paper_snapshot": db.query(func.max(ForwardPaperStatus.snapshot_date)).scalar(),
            "experiments": db.query(func.max(SystemEvent.created_at)).filter(
                SystemEvent.event_type == "experiments_run").scalar(),
        }
    finally:
        db.close()


def missed_cron_jobs(now: datetime, last_runs: dict) -> list[str]:
    return [job_id for job_id, _, _, trigger, lookback in CRON_JOBS
            if is_missed(last_scheduled_fire(trigger, now, lookback), last_runs.get(job_id))]


async def run_startup_catchup():
    """Run, once and in schedule order, any cron job whose last due run was missed."""
    now = datetime.now(timezone.utc)
    try:
        missed = missed_cron_jobs(now, last_run_times())
    except Exception as e:
        logger.error("Startup catch-up check failed", error=str(e))
        return
    if not missed:
        logger.info("Startup catch-up: nothing missed")
        return
    funcs = {job_id: globals()[fn] for job_id, fn, *_ in CRON_JOBS}
    for job_id in missed:
        logger.warning("Startup catch-up: running missed job", job=job_id)
        await funcs[job_id]()


def start_scheduler(now: datetime | None = None):
    """Register all jobs and start the scheduler."""
    now = now or datetime.now(timezone.utc)

    # One-off history/warm-up check right after startup
    scheduler.add_job(
        run_startup_history,
        id="startup_history",
        name="Startup history backfill + indicators",
        replace_existing=True,
        misfire_grace_time=None,
    )

    for job_id, fn, name, every, first in INTERVAL_JOBS:
        scheduler.add_job(
            globals()[fn],
            trigger=IntervalTrigger(seconds=int(every.total_seconds()), timezone="UTC"),
            id=job_id, name=name, replace_existing=True,
            next_run_time=now + first,
        )

    for job_id, fn, name, trigger, _ in CRON_JOBS:
        scheduler.add_job(globals()[fn], trigger=trigger, id=job_id, name=name,
                          replace_existing=True)

    scheduler.add_job(
        run_startup_catchup,
        id="startup_catchup",
        name="Run cron jobs missed while stopped",
        replace_existing=True,
        next_run_time=now + CATCHUP_DELAY,
        misfire_grace_time=None,
    )

    scheduler.start()
    logger.info(
        "Scheduler started",
        jobs=[
            "1h/5min", "4h/15min", "1d/1h",
            "scan/10min", "exits/5min", "outcomes/30min",
            "daily@01:00", "weekly@Sun02:00", "monthly@1st03:00",
            "forward@01:30", "expiry/5min", "startup_history", "snapshots/5min",
            "startup_catchup",
        ],
        first_runs="interval jobs start within 3 min; missed cron runs are caught up",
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
