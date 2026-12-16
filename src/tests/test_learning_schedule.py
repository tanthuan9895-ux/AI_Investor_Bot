"""Learning jobs must fire at the documented Vietnam local times."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from app.scheduler import data_scheduler as ds

VN = ZoneInfo("Asia/Ho_Chi_Minh")
NOW = datetime(2026, 12, 16, 12, 0, tzinfo=VN)  # a Wednesday


@pytest.fixture
def jobs(monkeypatch):
    monkeypatch.setattr(ds.scheduler, "start", lambda: None)
    ds.start_scheduler()
    yield ds.scheduler
    ds.scheduler.remove_all_jobs()


@pytest.mark.parametrize(
    "job_id, expected",
    [
        ("daily_learning", datetime(2026, 12, 17, 1, 0, tzinfo=VN)),
        ("weekly_learning", datetime(2026, 12, 20, 2, 0, tzinfo=VN)),  # Sunday
        ("monthly_learning", datetime(2027, 1, 1, 3, 0, tzinfo=VN)),
    ],
)
def test_next_run_time(jobs, job_id, expected):
    assert jobs.get_job(job_id).trigger.get_next_fire_time(None, NOW) == expected
