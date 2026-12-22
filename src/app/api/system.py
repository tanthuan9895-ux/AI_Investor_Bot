"""Read-only system status for the dashboard header and the recent-activity list."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.collector.validator import check_data_freshness
from app.database.database import get_db
from app.database.models import DataFreshness, SchedulerJobRun, StrategyConfig, SystemEvent

router = APIRouter(prefix="/api/system", tags=["system"])

# Event types shown as "recent activity" (others are operational noise)
ACTIVITY_TYPES = (
    "paper_entry", "paper_exit", "paper_order_rejected", "signal_approved", "signal_rejected",
    "signal_risk_rejected", "signal_auto_rejected", "experiments_run", "experiment_accepted",
    "experiment_rejected", "experiment_inconclusive", "strategy_rewrite_proposed",
    "history_backfill", "backfill_error", "collection_error",
)


def _iso(t: datetime | None) -> str | None:
    if t is None:
        return None
    return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)).isoformat()


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


@router.get("/status")
def system_status(db: Session = Depends(get_db)):
    """Trading mode, data freshness, last successful job runs and the active strategy."""
    from app.scheduler.data_scheduler import LAST_SUCCESS, last_run_times, scheduler

    rows = db.query(DataFreshness).all()
    fresh = []
    for r in rows:
        f = check_data_freshness(r.latest_closed_open_time, r.timeframe)
        fresh.append({"symbol": r.symbol, "timeframe": r.timeframe, "is_fresh": f["is_fresh"],
                      "latest_close_time": _iso(f.get("latest_close_time"))
                      if isinstance(f.get("latest_close_time"), datetime) else f.get("latest_close_time")})
    stale = [f"{x['symbol']} {x['timeframe']}" for x in fresh if not x["is_fresh"]]
    cfg = (db.query(StrategyConfig).filter_by(is_active=True)
           .order_by(StrategyConfig.version.desc()).first())
    try:
        cron = {k: _iso(v) if isinstance(v, datetime) else (str(v) if v else None)
                for k, v in last_run_times().items()}
    except Exception:          # status must never fail because of one source
        cron = {}
    return {
        "mode": "PAPER",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "scheduler_running": bool(scheduler.running),
        "data": {"series": len(fresh), "stale": stale, "all_fresh": bool(fresh) and not stale},
        # interval jobs: last success in this API process (null = not yet since the last restart)
        "last_success": {k: _iso(v) for k, v in LAST_SUCCESS.items()},
        "last_analysis": _iso(LAST_SUCCESS.get("strategy_scan")),
        "cron_last_run": cron,
        "strategy": ({"version": cfg.version, "name": cfg.name,
                      "strategy_type": getattr(cfg, "strategy_type", None),
                      "ledger_start": _iso(getattr(cfg, "ledger_start", None))} if cfg else None),
    }


@router.get("/events")
def recent_events(limit: int = Query(default=20, ge=1, le=100),
                  offset: int = Query(default=0, ge=0),
                  activity_only: bool = Query(default=True),
                  type: list[str] | None = Query(default=None),
                  db: Session = Depends(get_db)):
    """Newest system events (trades opened/closed, experiments, data problems...).

    `type` (repeatable) keeps only those event types; `offset` pages back in time.
    """
    q = db.query(SystemEvent)
    if activity_only:
        q = q.filter(SystemEvent.event_type.in_(ACTIVITY_TYPES))
    if type:
        q = q.filter(SystemEvent.event_type.in_(type))
    total = q.count()
    rows = (q.order_by(SystemEvent.created_at.desc(), SystemEvent.id.desc())
            .offset(offset).limit(limit).all())
    return {"events": [{"id": e.id, "type": e.event_type, "source": e.source,
                        "message": e.message, "created_at": _iso(e.created_at)} for e in rows],
            "total": total, "offset": offset, "limit": limit}


@router.get("/event-types")
def event_types(db: Session = Depends(get_db)):
    """Event types on record with their counts (for the audit filter)."""
    from sqlalchemy import func
    rows = (db.query(SystemEvent.event_type, func.count(SystemEvent.id))
            .group_by(SystemEvent.event_type).order_by(SystemEvent.event_type).all())
    return {"types": [{"type": t, "count": int(n), "activity": t in ACTIVITY_TYPES} for t, n in rows]}


@router.get("/jobs")
def scheduler_jobs(db: Session = Depends(get_db)):
    """Every scheduler job: kind, cadence, next run, and last success/failure (kept across restarts)."""
    from app.scheduler.data_scheduler import CRON_JOBS, INTERVAL_JOBS, last_run_times, scheduler

    runs = {r.job_id: r for r in db.query(SchedulerJobRun).all()}
    try:
        cron_records = last_run_times()
    except Exception:
        cron_records = {}

    def next_run(job_id):
        job = scheduler.get_job(job_id) if scheduler.running else None
        return _iso(job.next_run_time) if job and job.next_run_time else None

    def base(job_id, name, kind, schedule):
        r = runs.get(job_id)
        return {"id": job_id, "name": name, "kind": kind, **schedule,
                "next_run_at": next_run(job_id),
                "last_success_at": _iso(r.last_success_at) if r else None,
                "last_failure_at": _iso(r.last_failure_at) if r else None,
                "last_error": r.last_error if r else None}

    jobs = [base(job_id, name, "interval", {"every_seconds": int(every.total_seconds()), "cron": None})
            for job_id, _, name, every, _ in INTERVAL_JOBS]
    for job_id, _, name, trigger, _ in CRON_JOBS:
        row = base(job_id, name, "cron", {"every_seconds": None, "cron": str(trigger)})
        rec = cron_records.get(job_id)          # older runs, from the records the job writes
        stored = runs[job_id].last_success_at if job_id in runs else None
        if isinstance(rec, datetime) and (stored is None or _utc(rec) > _utc(stored)):
            row["last_success_at"] = _iso(rec)
        jobs.append(row)
    return {"scheduler_running": bool(scheduler.running), "jobs": jobs}
