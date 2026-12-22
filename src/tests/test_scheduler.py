"""Scheduler restart behaviour: quick first runs and catch-up of missed cron jobs."""

import asyncio
from datetime import datetime, timedelta, timezone

import pytest

from app.database.models import ForwardPaperStatus, LearningRun
from app.scheduler import data_scheduler as S

UTC = timezone.utc
NOW = datetime(2026, 12, 21, 6, 0, tzinfo=UTC)          # Monday 06:00 UTC
CRON = {job_id: trig for job_id, _, _, trig, _ in S.CRON_JOBS}
LOOKBACK = {job_id: lb for job_id, _, _, _, lb in S.CRON_JOBS}


def last(job_id, now=NOW):
    return S.last_scheduled_fire(CRON[job_id], now, LOOKBACK[job_id])


def test_last_scheduled_fire_for_each_cron_job():
    assert last("daily_learning") == datetime(2026, 12, 20, 18, 0, tzinfo=UTC)
    assert last("forward_paper_snapshot") == datetime(2026, 12, 20, 18, 30, tzinfo=UTC)
    assert last("weekly_learning") == datetime(2026, 12, 19, 19, 0, tzinfo=UTC)   # Saturday
    # 1st of month 03:00 Asia/Ho_Chi_Minh = previous day 20:00 UTC
    assert last("monthly_learning") == datetime(2026, 11, 30, 20, 0, tzinfo=UTC)
    assert last("experiments") == datetime(2026, 12, 20, 1, 0, tzinfo=UTC)        # Sunday
    # exactly at the fire time counts as due
    at = datetime(2026, 12, 21, 18, 0, tzinfo=UTC)
    assert last("daily_learning", at) == at


def test_is_missed():
    fire = datetime(2026, 12, 20, 18, 0, tzinfo=UTC)
    assert S.is_missed(fire, None)
    assert S.is_missed(fire, fire - timedelta(seconds=1))
    assert not S.is_missed(fire, fire + timedelta(seconds=5))
    assert not S.is_missed(fire, fire)                                   # started on time
    assert not S.is_missed(fire, datetime(2026, 12, 20, 18, 0, 5))     # naive = UTC
    assert not S.is_missed(None, None)


def test_missed_cron_jobs_from_last_runs():
    ran_ok = {
        "daily_learning": datetime(2026, 12, 20, 18, 0, 3, tzinfo=UTC),
        "weekly_learning": datetime(2026, 12, 19, 19, 0, 2, tzinfo=UTC),
        "monthly_learning": datetime(2026, 11, 30, 20, 0, 9, tzinfo=UTC),
        "forward_paper_snapshot": datetime(2026, 12, 20, 18, 30, 1, tzinfo=UTC),
        "experiments": datetime(2026, 12, 20, 1, 0, 30, tzinfo=UTC),
    }
    assert S.missed_cron_jobs(NOW, ran_ok) == []
    down = {**ran_ok, "daily_learning": datetime(2026, 12, 19, 18, 0, 2, tzinfo=UTC),
            "forward_paper_snapshot": None}
    assert S.missed_cron_jobs(NOW, down) == ["daily_learning", "forward_paper_snapshot"]


def test_last_run_times_reads_run_records(db):
    db.add(LearningRun(run_type="DAILY", run_date=NOW, status="COMPLETED",
                       started_at=datetime(2026, 12, 20, 18, 0, 4, tzinfo=UTC)))
    db.add(LearningRun(run_type="DAILY", run_date=NOW, status="COMPLETED",
                       started_at=datetime(2026, 12, 19, 18, 0, 4, tzinfo=UTC)))
    db.add(ForwardPaperStatus(strategy_version=1, snapshot_date=datetime(2026, 12, 19, 18, 30, tzinfo=UTC),
                              days_running=1, total_trades=0, data_gaps=0,
                              signals_generated=0, signals_expired=0))
    db.commit()
    runs = S.last_run_times()
    assert runs["daily_learning"] == datetime(2026, 12, 20, 18, 0, 4, tzinfo=UTC)
    assert runs["weekly_learning"] is None
    missed = S.missed_cron_jobs(NOW, runs)
    assert "daily_learning" not in missed
    assert {"weekly_learning", "monthly_learning", "forward_paper_snapshot",
            "experiments"} <= set(missed)


def test_startup_catchup_runs_only_missed_jobs_in_order(monkeypatch):
    calls = []
    for job_id, fn, *_ in S.CRON_JOBS:
        async def fake(job_id=job_id):
            calls.append(job_id)
        monkeypatch.setitem(S.__dict__, fn, fake)
    monkeypatch.setattr(S, "last_run_times", lambda: {
        "daily_learning": None, "weekly_learning": datetime.now(UTC),
        "monthly_learning": datetime.now(UTC), "forward_paper_snapshot": None,
        "experiments": datetime.now(UTC)})
    asyncio.run(S.run_startup_catchup())
    assert calls == ["daily_learning", "forward_paper_snapshot"]

    calls.clear()
    monkeypatch.setattr(S, "last_run_times", lambda: {k: datetime.now(UTC) for k in CRON})
    asyncio.run(S.run_startup_catchup())
    assert calls == []


def test_catchup_failure_does_not_raise(monkeypatch):
    def boom():
        raise RuntimeError("db down")
    monkeypatch.setattr(S, "last_run_times", boom)
    asyncio.run(S.run_startup_catchup())     # logged, not raised


@pytest.fixture
def registered(monkeypatch):
    monkeypatch.setattr(S.scheduler, "start", lambda *a, **k: None)
    S.start_scheduler(now=NOW)
    yield {j.id: j for j in S.scheduler.get_jobs()}
    S.scheduler.remove_all_jobs()


def test_interval_jobs_start_soon_after_startup_not_one_interval_later(registered):
    for job_id, _, _, every, first in S.INTERVAL_JOBS:
        job = registered[job_id]
        assert job.next_run_time == NOW + first
        assert first <= timedelta(minutes=3) and first < every
    # data is collected before the scan and exit check use it
    order = sorted(S.INTERVAL_JOBS, key=lambda j: j[4])
    ids = [j[0] for j in order]
    assert ids.index("collect_1h") < ids.index("exit_check") < ids.index("strategy_scan")
    assert registered["startup_catchup"].next_run_time == NOW + S.CATCHUP_DELAY
    assert set(registered) >= {j[0] for j in S.CRON_JOBS} | {"startup_history"}


def test_job_defaults_coalesce_and_never_overlap():
    assert S.scheduler._job_defaults == {"coalesce": True, "max_instances": 1,
                                         "misfire_grace_time": 300}
    assert str(S.scheduler.timezone) == "UTC"


def test_startup_indicator_recompute_runs_off_the_event_loop(monkeypatch):
    """A full recompute on the event loop froze the API for minutes after each restart."""
    import asyncio
    import threading

    from app.collector import indicator_engine
    from app.scheduler import data_scheduler as S

    main = threading.get_ident()
    seen = {}

    class FakeCollector:
        async def ensure_history(self):
            return []

    monkeypatch.setattr(S, "_get_collector", lambda: FakeCollector())
    monkeypatch.setattr(indicator_engine, "compute_all_indicators",
                        lambda: seen.setdefault("thread", threading.get_ident()))
    asyncio.run(S.run_startup_history())
    assert seen["thread"] != main
