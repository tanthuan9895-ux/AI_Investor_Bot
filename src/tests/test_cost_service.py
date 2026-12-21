"""Cost service + API: seeds, effective dates, tamper detection, snapshots, reproducibility."""

import asyncio
import math
import statistics
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.costs import engine as E
from app.costs import service as S
from app.costs.params import SCENARIOS_V1, params_hash
from app.database.models import CostAssumptionSet, FeeSchedule, MarketSnapshot, TradeCostRecord
from app.main import app
from tests.conftest import make_candles

NOW = datetime.now(timezone.utc)
DEPTH = {"lastUpdateId": 123,
         "bids": [["99.00", "1.0"], ["98.00", "2.0"]],
         "asks": [["101.00", "1.0"], ["102.00", "2.0"], ["103.00", "5.0"]]}


def api():
    return TestClient(app)  # no context manager -> scheduler not started


def add_snapshot(db, symbol="BTCUSDT", observed_at=None, depth=DEPTH):
    snap = S.snapshot_from_depth(symbol, depth, observed_at or NOW - timedelta(seconds=30))
    db.add(snap)
    db.commit()
    return snap


class FakeClient:
    def __init__(self, depth=DEPTH):
        self.depth = depth
        self.calls = []

    async def fetch_depth(self, symbol, limit=50):
        self.calls.append((symbol, limit))
        return self.depth

    async def fetch_futures_depth(self, symbol, limit=50):
        self.calls.append((f"{symbol}:PERP", limit))
        return self.depth

    async def close(self):
        pass


# ── Seeds & configuration ────────────────────────────────


def test_seeded_assumption_sets_match_code_and_hash(db):
    rows = {r.scenario: r for r in db.query(CostAssumptionSet).all()}
    assert set(rows) == {"OPTIMISTIC", "NORMAL", "CONSERVATIVE"}
    for scenario, row in rows.items():
        assert row.version == 1
        assert row.params == SCENARIOS_V1[scenario]  # migration inlines the same values
        assert row.params_hash == params_hash(row.params)


def test_seeded_fee_schedules_are_per_pair_and_unconfirmed(db):
    pairs = ["BNBUSDT", "BTCUSDT", "ETHUSDT", "SOLUSDT"]
    spot = db.query(FeeSchedule).filter_by(market="SPOT").all()
    assert sorted(r.symbol for r in spot) == pairs
    assert all(r.is_confirmed is False and r.taker_rate == D("0.001") for r in spot)
    perp = db.query(FeeSchedule).filter_by(market="USDM_PERP").all()
    assert sorted(r.symbol for r in perp) == pairs
    assert all(not r.is_confirmed and r.maker_rate == D("0.0002") and r.taker_rate == D("0.0005")
               and r.bnb_discount_rate == D("0.10") for r in perp)
    assert db.query(FeeSchedule).count() == 8


def test_fee_schedule_resolution_is_per_market(db):
    assert S.resolve_fee_schedule(db, "BTCUSDT", NOW).taker_rate == D("0.001")
    assert S.resolve_fee_schedule(db, "BTCUSDT", NOW, market="USDM_PERP").taker_rate == D("0.0005")
    assert S.fee_terms_resolver(db, "ETHUSDT", market="USDM_PERP")(NOW).maker_rate == D("0.0002")


def test_fee_schedule_effective_dates_and_default_fallback(db):
    t_new = datetime(2027, 1, 1, tzinfo=timezone.utc)
    seed = S.resolve_fee_schedule(db, "BTCUSDT", NOW)
    db.add(FeeSchedule(symbol="BTCUSDT", account_tier="REGULAR", maker_rate=D("0.0008"),
                       taker_rate=D("0.0009"), bnb_discount_rate=D("0.25"), effective_from=t_new,
                       source="test", is_confirmed=True))
    db.commit()
    assert S.resolve_fee_schedule(db, "BTCUSDT", NOW).id == seed.id          # history kept
    assert S.resolve_fee_schedule(db, "BTCUSDT", t_new).taker_rate == D("0.0009")
    assert S.resolve_fee_schedule(db, "ETHUSDT", t_new).id != seed.id        # other pair untouched

    old = datetime(2015, 1, 1, tzinfo=timezone.utc)
    with pytest.raises(S.CostConfigError) as e:
        S.resolve_fee_schedule(db, "BTCUSDT", old)
    assert e.value.code == "NO_FEE_SCHEDULE"
    db.add(FeeSchedule(symbol=None, account_tier="REGULAR", maker_rate=D("0.002"),
                       taker_rate=D("0.002"), bnb_discount_rate=D(0),
                       effective_from=datetime(2010, 1, 1, tzinfo=timezone.utc), source="default"))
    db.commit()
    assert S.resolve_fee_schedule(db, "BTCUSDT", old).symbol is None


def test_tampered_assumption_set_is_refused(db):
    row = S.resolve_assumption_set(db, "NORMAL")
    original = dict(row.params)
    try:
        db.execute(text("UPDATE cost_assumption_sets SET params = jsonb_set(params, '{impact_k}', '\"0\"') "
                        "WHERE id = :i"), {"i": row.id})
        db.commit()
        db.expire_all()
        with pytest.raises(S.CostConfigError) as e:
            S.resolve_assumption_set(db, "NORMAL")
        assert e.value.code == "ASSUMPTIONS_TAMPERED"
        body = api().get("/api/costs/assumption-sets").json()
        assert [s["hash_valid"] for s in body["assumption_sets"] if s["id"] == row.id] == [False]
    finally:
        db.query(CostAssumptionSet).filter_by(id=row.id).update({"params": original})
        db.commit()


def test_newest_active_version_wins_but_old_id_reproduces(db):
    v1 = S.resolve_assumption_set(db, "NORMAL")
    params = dict(SCENARIOS_V1["NORMAL"], impact_k="2.0")
    db.add(CostAssumptionSet(name="normal", version=2, scenario="NORMAL", params=params,
                             params_hash=params_hash(params), is_active=True))
    db.commit()
    assert S.resolve_assumption_set(db, "NORMAL").version == 2
    assert S.resolve_assumption_set(db, assumption_set_id=v1.id).version == 1


# ── Snapshots & stats ────────────────────────────────────


def test_capture_snapshot_with_public_depth(db):
    client = FakeClient()
    snap = asyncio.run(S.capture_snapshot(db, client, "btcusdt"))
    assert client.calls == [("BTCUSDT", 50)]
    assert (snap.best_bid, snap.best_ask, snap.mid) == (D(99), D(101), D(100))
    assert snap.spread_bps == D(200)
    assert snap.last_update_id == 123 and snap.source == S.SNAPSHOT_SOURCE
    assert snap.asks[0] == ["101.00", "1.0"]  # exact strings preserved


def test_capture_all_isolates_failures(db):
    class Flaky(FakeClient):
        async def fetch_depth(self, symbol, limit=50):
            if symbol == "SOLUSDT":
                raise RuntimeError("boom")
            return self.depth

    result = asyncio.run(S.capture_all_snapshots(db, Flaky()))
    assert "error" in result["SOLUSDT"]
    assert "error" not in result["SOLUSDT:USDM_PERP"]       # the other market still captured
    assert db.query(MarketSnapshot).filter_by(market="SPOT").count() == 3
    assert db.query(MarketSnapshot).filter_by(market="USDM_PERP").count() == 4
    perp = db.query(MarketSnapshot).filter_by(market="USDM_PERP").first()
    assert perp.source == "binance_usdm_public_depth"


def test_latest_snapshot_is_per_market(db):
    spot = add_snapshot(db, observed_at=NOW - timedelta(minutes=5))
    perp = S.snapshot_from_depth("BTCUSDT", DEPTH, NOW - timedelta(minutes=1), "USDM_PERP")
    db.add(perp)
    db.commit()
    assert S.latest_snapshot(db, "BTCUSDT", NOW).id == spot.id          # spot by default
    assert S.latest_snapshot(db, "BTCUSDT", NOW, "USDM_PERP").id == perp.id
    assert S.spread_stats(db, "BTCUSDT", now=NOW)["samples"] == 1


def test_latest_snapshot_never_uses_future_data(db):
    add_snapshot(db, observed_at=NOW - timedelta(hours=2))
    later = add_snapshot(db, observed_at=NOW)
    assert S.latest_snapshot(db, "BTCUSDT", NOW - timedelta(hours=1)).id != later.id
    assert S.latest_snapshot(db, "BTCUSDT", NOW - timedelta(hours=3)) is None


def test_spread_stats(db):
    for i, ask in enumerate(["100.02", "100.04", "100.10"]):
        add_snapshot(db, observed_at=NOW - timedelta(minutes=10 * (i + 1)),
                     depth={"bids": [["100", "1"]], "asks": [[ask, "1"]]})
    add_snapshot(db, observed_at=NOW - timedelta(hours=30))  # outside window
    st = S.spread_stats(db, "BTCUSDT", 24, now=NOW)
    assert st["samples"] == 3 and st["provenance"] == "OBSERVED"
    assert D(st["spread_bps"]["median"]) == round(D("0.04") / D("100.02") * 10000, 4)
    assert D(st["spread_bps"]["max"]) == round(D("0.10") / D("100.05") * 10000, 4)


@pytest.mark.parametrize("tf", ["1h", "4h", "1d"])
def test_market_stats_uses_closed_candles_of_timeframe(db, tf):
    closes = [100 + (i % 3) for i in range(25)]
    make_candles(db, "ETHUSDT", tf, closes, forming=True)
    st = S.market_stats(db, "ETHUSDT", tf, lookback=20)
    tail = closes[-21:]
    rets = [math.log(b / a) for a, b in zip(tail, tail[1:])]
    assert st.timeframe == tf and st.bars == 20
    assert float(st.sigma_bar) == pytest.approx(statistics.stdev(rets))
    assert float(st.avg_quote_volume_bar) == pytest.approx(sum(100.0 * c for c in tail[1:]) / 20)


def test_market_stats_without_candles(db):
    st = S.market_stats(db, "SOLUSDT", "4h")
    assert st.sigma_bar is None and st.avg_quote_volume_bar is None


# ── Pricing via service ──────────────────────────────────


def test_price_uses_snapshot_and_records_provenance(db):
    snap = add_snapshot(db)
    leg = S.price(db, symbol="BTCUSDT", side="BUY", quantity="2", scenario="OPTIMISTIC")
    assert (leg.vwap, leg.spread_quote, leg.slippage_quote) == (D("101.5"), D(2), D(1))
    assert leg.fee_rate == D("0.00075") and leg.fee_asset == "BNB"
    assert leg.fee_amount_asset is None  # no BNBUSDT snapshot -> BNB amount not guessed
    assert E.FEE_SCHEDULE_UNCONFIRMED in leg.warnings
    assert leg.refs["snapshot_id"] == snap.id and leg.refs["params_hash"]

    rec = S.record_leg(db, leg, context="ESTIMATE", priced_at=NOW, ref_type="test", ref_id="x")
    db.commit()
    stored = db.get(TradeCostRecord, rec.id)
    assert stored.snapshot_id == snap.id
    assert stored.assumption_set_id == leg.refs["assumption_set_id"]
    assert stored.fee_schedule_id == leg.refs["fee_schedule_id"]
    assert stored.total_cost_quote == leg.total_cost_quote
    assert stored.provenance["mid"] == "OBSERVED"


def test_price_with_notional(db):
    add_snapshot(db)
    leg = S.price(db, symbol="BTCUSDT", side="BUY", notional_quote="150")
    assert leg.quantity == D("1.5")  # 150 / mid 100


def test_price_without_snapshot_falls_back_to_candle_and_says_so(db):
    make_candles(db, "SOLUSDT", "1h", [50.0] * 30)
    leg = S.price(db, symbol="SOLUSDT", side="BUY", quantity="1")
    assert leg.mid == D("50.0")
    assert S.MID_FROM_CANDLE in leg.warnings and E.NO_ORDER_BOOK in leg.warnings
    assert leg.provenance["spread"] == leg.provenance["slippage"] == E.ASSUMED

    with pytest.raises(S.CostConfigError) as e:
        S.price(db, symbol="BNBUSDT", side="BUY", quantity="1")
    assert e.value.code == "NO_MARKET_DATA"


def test_price_flags_stale_snapshot(db):
    add_snapshot(db, observed_at=NOW - timedelta(minutes=30))
    leg = S.price(db, symbol="BTCUSDT", side="SELL", quantity="1")
    assert E.STALE_SNAPSHOT in leg.warnings


def test_historical_estimate_is_reproducible(db):
    t = NOW - timedelta(hours=1)
    add_snapshot(db, observed_at=t - timedelta(seconds=5))
    first = S.price(db, symbol="BTCUSDT", side="BUY", quantity="2", at=t)
    # new data and a new assumption version arrive later
    add_snapshot(db, observed_at=NOW, depth={"bids": [["150", "9"]], "asks": [["151", "9"]]})
    params = dict(SCENARIOS_V1["NORMAL"], spread_multiplier="3.0")
    db.add(CostAssumptionSet(name="normal", version=2, scenario="NORMAL", params=params,
                             params_hash=params_hash(params)))
    db.commit()
    again = S.price(db, symbol="BTCUSDT", side="BUY", quantity="2", at=t,
                    assumption_set_id=first.refs["assumption_set_id"])
    assert again.to_dict() == first.to_dict()


def test_round_trip_service_identity_and_labels(db):
    add_snapshot(db)
    out = S.round_trip(db, symbol="BTCUSDT", quantity="2", exit_mid="110")
    entry, exit_, summ = out["entry"], out["exit"], out["summary"]
    assert exit_["provenance"]["mid"] == "ASSUMED" and S.EXIT_PRICE_ASSUMED in exit_["warnings"]
    assert D(exit_["mid"]) == D(110)
    assert D(summ["gross_pnl"]) == D(20)
    lhs = D(summ["net_pnl"])
    rhs = (D(exit_["simulated_price"]) - D(entry["simulated_price"])) * 2 - D(summ["costs"]["fees"])
    assert abs(lhs - rhs) < D("1e-6")


# ── API ──────────────────────────────────────────────────


def test_api_lists_config(db):
    c = api()
    fees = c.get("/api/costs/fee-schedules").json()["fee_schedules"]
    assert len(fees) == 8 and all(f["provenance"] == "CONFIGURED" for f in fees)
    assert sorted({f["market"] for f in fees}) == ["SPOT", "USDM_PERP"]
    sets = c.get("/api/costs/assumption-sets").json()["assumption_sets"]
    assert {s["scenario"] for s in sets} == {"OPTIMISTIC", "NORMAL", "CONSERVATIVE"}
    assert all(s["hash_valid"] for s in sets)


def test_api_estimate_and_record(db):
    add_snapshot(db)
    c = api()
    r = c.post("/api/costs/estimate", json={"symbol": "BTCUSDT", "side": "BUY", "quantity": "2",
                                            "scenario": "CONSERVATIVE", "record": True})
    assert r.status_code == 200, r.text
    body = r.json()
    assert D(body["spread_quote"]) == D(3) and D(body["slippage_quote"]) == D("1.5")
    assert db.get(TradeCostRecord, body["record_id"]).context == "ESTIMATE"


@pytest.mark.parametrize("payload,status", [
    ({"symbol": "DOGEUSDT", "side": "BUY", "quantity": "1"}, 400),
    ({"symbol": "BTCUSDT", "side": "BUY"}, 422),
    ({"symbol": "BTCUSDT", "side": "BUY", "quantity": "1", "notional_quote": "5"}, 422),
    ({"symbol": "BTCUSDT", "side": "HOLD", "quantity": "1"}, 422),
    ({"symbol": "BTCUSDT", "side": "BUY", "quantity": "1", "timeframe": "15m"}, 422),
    ({"symbol": "BTCUSDT", "side": "BUY", "quantity": "1", "order_type": "LIMIT"}, 400),
    ({"symbol": "BNBUSDT", "side": "BUY", "quantity": "1"}, 503),
])
def test_api_estimate_validation(db, payload, status):
    add_snapshot(db)
    assert api().post("/api/costs/estimate", json=payload).status_code == status


def test_api_round_trip(db):
    add_snapshot(db)
    r = api().post("/api/costs/round-trip", json={"symbol": "BTCUSDT", "notional_quote": "200",
                                                  "exit_mid": "110"})
    assert r.status_code == 200, r.text
    assert r.json()["summary"]["direction"] == "LONG"


def test_api_snapshots_capture_and_stats(db, monkeypatch):
    monkeypatch.setattr("app.api.costs.BinanceClient", FakeClient)
    c = api()
    r = c.post("/api/costs/snapshots/capture")
    pairs = {"BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"}
    assert r.status_code == 200 and set(r.json()["captured"]) == pairs | {f"{p}:USDM_PERP" for p in pairs}
    snaps = c.get("/api/costs/snapshots/ETHUSDT?levels=true").json()["snapshots"]
    assert len(snaps) == 1 and snaps[0]["provenance"] == "OBSERVED" and len(snaps[0]["asks"]) == 3
    assert snaps[0]["market"] == "SPOT"
    perp = c.get("/api/costs/snapshots/ETHUSDT?market=USDM_PERP").json()["snapshots"]
    assert len(perp) == 1 and perp[0]["market"] == "USDM_PERP"
    assert c.get("/api/costs/snapshots/ETHUSDT?market=COIN_M").status_code == 400
    assert c.get("/api/costs/snapshots/ETHUSDT/stats").json()["samples"] == 1
    r = c.get("/api/costs/snapshots/XRPUSDT")
    assert r.status_code == 400 and r.json()["detail"].startswith("BAD_SYMBOL:")
