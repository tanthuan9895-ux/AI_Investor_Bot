"""Read-side API additions for the dashboard (no strategy behaviour involved): reason codes,
trade paging, signal_uid on positions, open notional / exposure on the portfolio."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.api.reason_codes import reason_code
from app.database.models import PaperTrade
from app.main import app
from tests.conftest import make_config, make_signal

NOW = datetime(2026, 12, 22, 12, 0, tzinfo=timezone.utc)
_n = iter(range(10_000))


def trade(db, status="CLOSED_SIGNAL", notional=1000.0, entry_time=None, **kw):
    i = next(_n)
    t = PaperTrade(trade_uid=f"g{i}", signal_uid=f"sig{i}", strategy_version=12, symbol=kw.get("symbol", "BTCUSDT"),
                   direction="LONG", status=status, planned_entry=100, actual_entry=100,
                   entry_time=entry_time or NOW - timedelta(hours=i + 1), quantity=1, notional_usdt=notional,
                   exit_price=None if status == "OPEN" else 101,
                   exit_time=None if status == "OPEN" else NOW - timedelta(hours=i),
                   net_pnl=None if status == "OPEN" else 1.0)
    db.add(t)
    db.commit()
    return t


def test_reason_codes_cover_every_sentence_the_backend_writes():
    cases = {
        "Risk check failed: Max positions reached (4/4)": "MAX_POSITIONS",
        "Risk check failed: Signal risk 60.00 > max 50.00": "RISK_PER_TRADE",
        "Risk check failed: Aggregate risk would be 210.00 > max 200.00": "AGGREGATE_RISK",
        "Risk check failed: Insufficient virtual cash: position 2505.00 > available 1744.26": "INSUFFICIENT_CASH",
        "Risk check failed: R:R 1.20 < minimum 2.00": "LOW_REWARD_RISK",
        "Risk check failed: Already have an open LONG position on BTCUSDT": "DUPLICATE_POSITION",
        "SHORT is not executable on Spot (allow_short=false)": "SHORT_DISABLED",
        "Score class WATCHLIST is not approvable": "SCORE_NOT_APPROVABLE",
        "Superseded by newer signal abc": "SUPERSEDED",
        "Auto-approval: simulated entry rejected 3 times (NO_LIQUIDITY)": "ENTRY_REJECTED",
        "owner did not like it": "OTHER",
    }
    for text, code in cases.items():
        assert reason_code(text) == code, text
    assert reason_code(None) is None and reason_code("") is None


def test_signal_endpoints_return_the_code_next_to_the_text(db):
    make_config(db)
    make_signal(db, signal_uid="r1", approval_status="REJECTED",
                rejection_reason="Risk check failed: Insufficient virtual cash: position 1.00 > available 0.50")
    c = TestClient(app)
    one = c.get("/api/trading/signals/r1").json()
    assert one["rejection_code"] == "INSUFFICIENT_CASH"
    assert one["rejection_reason"].startswith("Risk check failed")
    hist = c.get("/api/trading/signals/history").json()["signals"]
    assert [s["rejection_code"] for s in hist if s["signal_uid"] == "r1"] == ["INSUFFICIENT_CASH"]


def test_trades_page_with_offset_and_report_the_total(db):
    make_config(db)
    for _ in range(5):
        trade(db)
    c = TestClient(app)
    first = c.get("/api/trading/trades", params={"limit": 2}).json()
    second = c.get("/api/trading/trades", params={"limit": 2, "offset": 2}).json()
    last = c.get("/api/trading/trades", params={"limit": 2, "offset": 4}).json()
    assert first["total"] == 5 and first["count"] == 2 and first["offset"] == 0
    uids = [t["trade_uid"] for p in (first, second, last) for t in p["trades"]]
    assert len(uids) == 5 and len(set(uids)) == 5
    assert c.get("/api/trading/trades", params={"offset": -1}).status_code == 422


def test_positions_carry_the_signal_uid(db):
    make_config(db)
    o = trade(db, status="OPEN")
    cl = trade(db)
    c = TestClient(app)
    open_ = c.get("/api/trading/positions").json()["positions"]
    closed_ = c.get("/api/trading/positions", params={"state": "closed"}).json()["positions"]
    assert open_[0]["signal_uid"] == o.signal_uid
    assert closed_[0]["signal_uid"] == cl.signal_uid


def test_portfolio_reports_open_notional_and_exposure_of_the_ledger_only(db):
    make_config(db, version=12, ledger_start=NOW - timedelta(days=1))
    trade(db, status="OPEN", notional=2500.0, entry_time=NOW - timedelta(days=3))   # before the ledger
    c = TestClient(app)
    p = c.get("/api/trading/portfolio").json()
    assert p["open_notional_usdt"] == 0.0
    trade(db, status="OPEN", notional=2500.0, entry_time=NOW - timedelta(hours=2))
    trade(db, status="OPEN", notional=1500.0, entry_time=NOW - timedelta(hours=1))
    p = c.get("/api/trading/portfolio").json()
    assert p["open_notional_usdt"] == 4000.0
    # equity unknown (trades exist but no snapshot yet) -> exposure unknown, never invented
    assert p["equity"] is None and p["exposure_pct"] is None


# ── Data: SMA and background backfill ────────────────────


def test_sma_endpoint_matches_the_strategy_formula_and_skips_forming_candles(db):
    from tests.conftest import make_candles
    closes = [float(i) for i in range(1, 61)]          # 60 closed daily candles 1..60
    make_candles(db, "BTCUSDT", "1d", closes, forming=True)
    c = TestClient(app)
    r = c.get("/api/data/sma/btcusdt/1d", params={"length": 50, "limit": 5}).json()
    assert r["length"] == 50 and r["count"] == 5
    # newest SMA50 = mean(11..60) = 35.5; the forming candle is not used
    assert r["points"][-1]["sma"] == 35.5
    assert [p["sma"] for p in r["points"]] == [31.5, 32.5, 33.5, 34.5, 35.5]
    short = c.get("/api/data/sma/BTCUSDT/1d", params={"length": 50, "limit": 100}).json()
    assert short["count"] == 11                         # only once 50 closes exist
    assert c.get("/api/data/sma/BTCUSDT/2h").status_code == 400


def test_backfill_starts_in_the_background_and_reports_status(monkeypatch):
    import asyncio
    from app.api import data as data_api

    class FakeService:
        async def backfill_all(self):
            await asyncio.sleep(0)
            return [{"symbol": "BTCUSDT", "stored": 3}]

        async def close(self):
            pass

    monkeypatch.setattr(data_api, "CollectorService", FakeService)
    data_api.BACKFILL_STATE.update(status="idle", results=None, error=None)
    with TestClient(app) as c:
        r = c.post("/api/data/backfill")
        assert r.status_code == 202 and r.json()["status"] == "started"
        for _ in range(50):
            st = c.get("/api/data/backfill/status").json()
            if st["status"] != "running":
                break
        assert st["status"] == "complete" and st["results"] == [{"symbol": "BTCUSDT", "stored": 3}]


def test_second_backfill_while_running_is_refused():
    from app.api import data as data_api
    data_api.BACKFILL_STATE["status"] = "running"
    try:
        assert TestClient(app).post("/api/data/backfill").status_code == 409
    finally:
        data_api.BACKFILL_STATE["status"] = "idle"


# ── Learning and strategy metadata ───────────────────────


def test_experiment_list_drops_per_trade_entries_unless_asked():
    from app.api.learning import _without_entries
    d = {"id": 1, "dev_results": {"baseline": {"entries": [1, 2], "scenarios": {"X": 1}},
                                  "candidate": {"entries": [3], "backtest_ids": [9]}, "quarters": {"2024-P1": 1.0}},
         "holdout_results": None}
    out = _without_entries(d)
    assert out["dev_results"]["baseline"] == {"scenarios": {"X": 1}}
    assert out["dev_results"]["candidate"] == {"backtest_ids": [9]}
    assert out["dev_results"]["quarters"] == {"2024-P1": 1.0}
    assert d["dev_results"]["baseline"]["entries"] == [1, 2]          # the stored record is untouched


def test_learning_runs_report_null_ratios_without_trades(db):
    from app.database.models import LearningRun
    db.add_all([
        LearningRun(run_type="DAILY", run_date=NOW, status="COMPLETED", total_closed_trades=0,
                    win_rate=0.0, profit_factor=0.0, expectancy_r=0.0, net_pnl=0.0, started_at=NOW),
        LearningRun(run_type="DAILY", run_date=NOW, status="COMPLETED", total_closed_trades=2,
                    win_rate=50.0, profit_factor=1.5, expectancy_r=0.2, net_pnl=10.0,
                    started_at=NOW + timedelta(minutes=1)),
    ])
    db.commit()
    runs = TestClient(app).get("/api/learning/runs").json()["runs"]
    with_trades, empty = runs[0], runs[1]
    assert (with_trades["win_rate"], with_trades["profit_factor"], with_trades["expectancy_r"]) == (50.0, 1.5, 0.2)
    assert (empty["win_rate"], empty["profit_factor"], empty["expectancy_r"]) == (None, None, None)
    one = TestClient(app).get(f"/api/learning/runs/{empty['id']}").json()
    assert one["win_rate"] is None and one["total_trades"] == 0


def test_config_exposes_the_rs1_rules_the_strategy_applies(db):
    make_config(db, version=12, strategy_type="SMA_TREND", sma_length=50, allow_short=True,
                short_module="FAILED_RALLY", regime_sma_length=100)
    rules = TestClient(app).get("/api/trading/config").json()["short_rules"]
    assert rules["stop_window_days"] == 5 and rules["min_stop_pct"] == 0.5
    assert rules["target_r"] == 2.0 and rules["max_days"] == 15
    assert rules["regime_symbol"] == "BTCUSDT" and rules["regime_sma_length"] == 100


def test_config_short_rules_null_when_the_short_book_is_off(db):
    make_config(db, version=4)
    assert TestClient(app).get("/api/trading/config").json()["short_rules"] is None


def test_strategy_versions_list_roles_and_test_counts(db):
    from app.database.models import BacktestRun
    make_config(db, version=4, is_active=False)
    make_config(db, version=12)
    db.add(BacktestRun(strategy_version=4, symbol="BTCUSDT", data_split="IN_SAMPLE",
                       start_date=NOW - timedelta(days=30), end_date=NOW, status="COMPLETED"))
    db.commit()
    vs = TestClient(app).get("/api/trading/strategy-versions").json()["versions"]
    assert [v["version"] for v in vs] == [12, 4]
    assert vs[0]["is_active"] is True and vs[1]["backtests"] == 1 and vs[0]["backtests"] == 0
    assert vs[1]["last_backtest_at"] is not None


# ── Quality gate and forward paper ───────────────────────


def _gate(db, **kw):
    from app.database.models import QualityGateReport
    values = dict(strategy_version=12, overall_status="INCONCLUSIVE", system_status="PASS",
                  trading_status="INCONCLUSIVE", closed_trades=3, profit_factor=None,
                  max_drawdown_pct=1.2, expectancy_r=0.3, net_pnl=40.0, win_rate=100.0,
                  forward_paper_days=10, regimes_covered="BULL", sample_sufficient=False)
    values.update(kw)
    r = QualityGateReport(**values)
    db.add(r)
    db.commit()
    return r


def test_gate_report_lists_each_criterion_against_its_threshold(db):
    r = _gate(db)
    detail = TestClient(app).get(f"/api/quality-gate/reports/{r.id}").json()
    crit = {c["key"]: c for c in detail["criteria"]}
    assert crit["closed_trades"] == {"key": "closed_trades", "kind": "sample", "value": 3,
                                     "operator": ">=", "threshold": 50, "met": False}
    assert crit["regime_count"]["value"] == 1 and crit["regime_count"]["met"] is False
    assert crit["forward_paper_days"]["threshold"] == 90
    assert crit["profit_factor"]["value"] is None and crit["profit_factor"]["met"] is True  # no losses, net > 0
    assert crit["max_drawdown_pct"]["met"] is True and crit["expectancy_r"]["met"] is True
    assert detail["overall_status"] == "INCONCLUSIVE"                                     # verdict untouched
    listed = TestClient(app).get("/api/quality-gate/reports").json()["reports"][0]
    assert len(listed["criteria"]) == 6


def test_gate_criteria_unknown_values_are_not_judged(db):
    r = _gate(db, closed_trades=0, net_pnl=None, max_drawdown_pct=None, expectancy_r=None)
    crit = {c["key"]: c for c in TestClient(app).get(f"/api/quality-gate/reports/{r.id}").json()["criteria"]}
    assert crit["profit_factor"]["met"] is None
    assert crit["max_drawdown_pct"]["met"] is None and crit["expectancy_r"]["met"] is None


def test_forward_paper_history_carries_version_and_null_ratios_before_trades(db):
    from app.database.models import ForwardPaperStatus
    db.add_all([
        ForwardPaperStatus(strategy_version=12, snapshot_date=NOW - timedelta(days=1), days_running=1,
                           total_trades=0, win_rate=0.0, profit_factor=0.0, expectancy_r=0.0),
        ForwardPaperStatus(strategy_version=12, snapshot_date=NOW, days_running=2,
                           total_trades=1, win_rate=100.0, profit_factor=None, expectancy_r=1.8),
    ])
    db.commit()
    snaps = TestClient(app).get("/api/quality-gate/forward-paper").json()["snapshots"]
    assert snaps[0]["strategy_version"] == 12 and snaps[0]["win_rate"] == 100.0
    assert snaps[0]["expectancy_r"] == 1.8
    assert (snaps[1]["win_rate"], snaps[1]["profit_factor"], snaps[1]["expectancy_r"]) == (None, None, None)


# ── System: job runs, jobs list, events paging ───────────


def test_job_runs_are_recorded_and_listed(db):
    from app.database.models import SchedulerJobRun
    from app.scheduler import data_scheduler as ds
    ds._mark_success("exit_check")
    ds._mark_failure("collect_1h", "collection failed for BTCUSDT")
    ds._mark_failure("exit_check", "boom")          # a later failure keeps the earlier success
    db.expire_all()
    rows = {r.job_id: r for r in db.query(SchedulerJobRun).all()}
    assert rows["exit_check"].last_success_at is not None and rows["exit_check"].last_error == "boom"
    assert rows["collect_1h"].last_success_at is None

    jobs = {j["id"]: j for j in TestClient(app).get("/api/system/jobs").json()["jobs"]}
    assert set(jobs) == {j[0] for j in ds.INTERVAL_JOBS} | {j[0] for j in ds.CRON_JOBS}
    assert jobs["exit_check"]["kind"] == "interval" and jobs["exit_check"]["every_seconds"] == 300
    assert jobs["exit_check"]["last_success_at"] and jobs["exit_check"]["last_failure_at"]
    assert jobs["collect_1h"]["last_error"] == "collection failed for BTCUSDT"
    assert jobs["daily_learning"]["kind"] == "cron" and "hour='18'" in jobs["daily_learning"]["cron"]


def test_cron_job_falls_back_to_its_run_records(db):
    from app.database.models import LearningRun
    db.add(LearningRun(run_type="DAILY", run_date=NOW, status="COMPLETED", total_closed_trades=0,
                       started_at=NOW))
    db.commit()
    jobs = {j["id"]: j for j in TestClient(app).get("/api/system/jobs").json()["jobs"]}
    assert jobs["daily_learning"]["last_success_at"].startswith(NOW.date().isoformat())
    assert jobs["weekly_learning"]["last_success_at"] is None


def test_job_failure_recording_never_raises(monkeypatch):
    from app.scheduler import data_scheduler as ds
    import app.database.database as database

    class Broken:
        def execute(self, *a, **k): raise RuntimeError("db down")
        def rollback(self): pass
        def close(self): pass
    monkeypatch.setattr(database, "SessionLocal", lambda: Broken())
    ds._mark_success("exit_check")                   # logged, not raised
    assert "exit_check" in ds.LAST_SUCCESS


def test_events_paging_and_type_filter(db):
    from app.database.models import SystemEvent
    for i in range(5):
        db.add(SystemEvent(event_type="paper_entry", source="t", message=f"e{i}",
                           created_at=NOW + timedelta(minutes=i)))
    db.add(SystemEvent(event_type="signal_rejected", source="t", message="r", created_at=NOW))
    db.add(SystemEvent(event_type="startup", source="t", message="s", created_at=NOW))
    db.commit()
    c = TestClient(app)
    page = c.get("/api/system/events?limit=2&offset=2").json()
    assert page["total"] == 6 and [e["message"] for e in page["events"]] == ["e2", "e1"]
    only = c.get("/api/system/events?type=signal_rejected").json()
    assert only["total"] == 1 and only["events"][0]["type"] == "signal_rejected"
    everything = c.get("/api/system/events?activity_only=false&type=startup").json()
    assert everything["total"] == 1
    types = {t["type"]: t for t in c.get("/api/system/event-types").json()["types"]}
    assert types["paper_entry"]["count"] == 5 and types["startup"]["activity"] is False
