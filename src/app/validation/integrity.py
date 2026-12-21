"""
Read-only system integrity checks (Step 7 validation evidence).

    python -m app.validation.integrity [--binance-sample N] [--json]

Each check returns {"area", "check", "status", "evidence"} with status PASS / FAIL /
INCONCLUSIVE. INCONCLUSIVE means there is not enough data to decide — never a silent pass.
Nothing here writes to the database or calls a private (signed) endpoint; the optional
Binance comparison uses the public klines endpoint only.
"""

import argparse
import asyncio
import json
import random
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.analytics.trade_metrics import closed_trades, trade_costs
from app.collector.collector_service import SYMBOLS, TIMEFRAMES
from app.database.database import SessionLocal
from app.database.models import (
    BacktestRun,
    MARKET_SPOT,
    MARKETS,
    MarketSnapshot,
    OHLCVCandle,
    PaperOrder,
    PaperTrade,
    TradeCostRecord,
    WalkForwardWindow,
)

TF = {"1h": timedelta(hours=1), "4h": timedelta(hours=4), "1d": timedelta(days=1)}
TOL = 1e-6
# The backtest trade log stores each money field rounded to 6 decimals; an identity over
# five rounded fields can be off by at most 5 * 0.5e-6.
TRADE_LOG_TOL = 2.5e-6 + 1e-9
SNAPSHOT_INTERVAL = timedelta(minutes=5)


def result(area, check, status, **evidence):
    return {"area": area, "check": check, "status": status, "evidence": evidence}


def _utc(dt):
    return dt if dt is None or dt.tzinfo else dt.replace(tzinfo=timezone.utc)


# ── 1/2. market + historical data ────────────────────────


def check_candles(db: Session) -> list[dict]:
    out = []
    for sym in SYMBOLS:
        for tf in TIMEFRAMES:
            rows = (db.query(OHLCVCandle.open_time, OHLCVCandle.open, OHLCVCandle.high,
                             OHLCVCandle.low, OHLCVCandle.close, OHLCVCandle.volume,
                             OHLCVCandle.is_closed)
                    .filter_by(symbol=sym, timeframe=tf).order_by(OHLCVCandle.open_time).all())
            if not rows:
                out.append(result("market_data", f"candles {sym} {tf}", "INCONCLUSIVE", count=0))
                continue
            times = [_utc(r.open_time) for r in rows]
            dups = sum(c - 1 for c in Counter(times).values() if c > 1)
            gaps = [(a.isoformat(), b.isoformat()) for a, b in zip(times, times[1:])
                    if b - a != TF[tf] and b != a]
            bad_ohlc = sum(1 for r in rows if not (
                r.low <= min(r.open, r.close) and r.high >= max(r.open, r.close)
                and r.low > 0 and r.volume >= 0))
            forming = [i for i, r in enumerate(rows) if not r.is_closed]
            forming_ok = all(i == len(rows) - 1 for i in forming)
            status = "PASS" if not dups and not gaps and not bad_ohlc and forming_ok else "FAIL"
            out.append(result("market_data", f"candles {sym} {tf}", status, count=len(rows),
                              first=times[0].isoformat(), last=times[-1].isoformat(),
                              duplicates=dups, gaps=len(gaps), gap_examples=gaps[:3],
                              invalid_ohlc=bad_ohlc, forming_candles=len(forming),
                              forming_only_latest=forming_ok))
    return out


async def _fetch_klines(symbol, tf, start_ms, limit):
    import httpx
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get("https://api.binance.com/api/v3/klines",
                        params={"symbol": symbol, "interval": tf, "startTime": start_ms,
                                "limit": limit})
        r.raise_for_status()
        return r.json()


def check_against_binance(db: Session, per_series: int, seed: int = 7) -> list[dict]:
    """Random closed candles must equal Binance's public klines exactly."""
    rng = random.Random(seed)
    out = []
    for sym in SYMBOLS:
        for tf in TIMEFRAMES:
            rows = (db.query(OHLCVCandle).filter_by(symbol=sym, timeframe=tf, is_closed=True)
                    .order_by(OHLCVCandle.open_time).all())
            if not rows:
                continue
            sample = rng.sample(rows, min(per_series, len(rows)))
            mism = []
            for c in sample:
                ms = int(_utc(c.open_time).timestamp() * 1000)
                k = asyncio.run(_fetch_klines(sym, tf, ms, 1))
                if not k or k[0][0] != ms:
                    mism.append({"open_time": c.open_time.isoformat(), "reason": "missing on Binance"})
                    continue
                ours = [c.open, c.high, c.low, c.close, c.volume, c.quote_volume]
                theirs = [float(x) for x in (k[0][1], k[0][2], k[0][3], k[0][4], k[0][5], k[0][7])]
                if any(abs(a - b) > 1e-9 * max(1.0, abs(b)) for a, b in zip(ours, theirs)):
                    mism.append({"open_time": c.open_time.isoformat(), "db": ours, "binance": theirs})
            out.append(result("historical_data", f"binance match {sym} {tf}",
                              "PASS" if not mism else "FAIL", sampled=len(sample),
                              mismatches=len(mism), examples=mism[:2]))
    return out


def check_snapshot_cadence(db: Session) -> list[dict]:
    out = []
    for market, sym in [(m, s) for m in MARKETS for s in SYMBOLS]:
        label = sym if market == MARKET_SPOT else f"{sym} {market}"
        times = [_utc(t) for (t,) in db.query(MarketSnapshot.observed_at)
                 .filter_by(symbol=sym, market=market).order_by(MarketSnapshot.observed_at)]
        if len(times) < 2:
            out.append(result("scheduler", f"order book snapshots {label}", "INCONCLUSIVE",
                              snapshots=len(times)))
            continue
        span = times[-1] - times[0]
        expected = int(span / SNAPSHOT_INTERVAL) + 1
        late = [(a.isoformat(), (b - a).total_seconds()) for a, b in zip(times, times[1:])
                if b - a > SNAPSHOT_INTERVAL * 2]
        coverage = len(times) / expected
        out.append(result("scheduler", f"order book snapshots {label}",
                          "PASS" if coverage >= 0.95 and not late else "FAIL",
                          snapshots=len(times), expected=expected, coverage=round(coverage, 4),
                          span_hours=round(span.total_seconds() / 3600, 2),
                          gaps_over_10min=len(late), gap_examples=late[:3]))
    return out


def check_collection_freshness(db: Session, now: datetime) -> list[dict]:
    out = []
    for sym in SYMBOLS:
        for tf in TIMEFRAMES:
            last = db.query(func.max(OHLCVCandle.open_time)).filter_by(
                symbol=sym, timeframe=tf, is_closed=True).scalar()
            if last is None:
                continue
            # the last closed candle must have closed within one bar + the collection period
            age = now - (_utc(last) + TF[tf])
            limit = TF[tf] + {"1h": timedelta(minutes=10), "4h": timedelta(minutes=20),
                              "1d": timedelta(hours=2)}[tf]
            out.append(result("scheduler", f"collection freshness {sym} {tf}",
                              "PASS" if age <= limit else "FAIL",
                              last_closed_open_time=_utc(last).isoformat(),
                              seconds_since_close=int(age.total_seconds()),
                              allowed_seconds=int(limit.total_seconds())))
    return out


# ── 4. backtests ─────────────────────────────────────────


def _metrics(scenario: dict) -> dict:
    """Single runs nest metrics under 'metrics'; pooled walk-forward reports do not."""
    return scenario.get("metrics", scenario)


def check_backtests(db: Session) -> list[dict]:
    out = []
    runs = db.query(BacktestRun).filter(BacktestRun.status == "COMPLETED",
                                        BacktestRun.cost_report.isnot(None)).all()
    if not runs:
        return [result("backtesting", "cost report identities", "INCONCLUSIVE", runs=0)]
    bad, trades_checked, scen_bad = [], 0, []
    for run in runs:
        rep = run.cost_report
        for t in rep.get("trades", []):
            trades_checked += 1
            costs = sum(float(t[k]) for k in ("fees", "spread", "slippage", "impact"))
            funding = float(t.get("funding") or 0)   # perp SHORT trades only
            if abs(float(t["gross_pnl"]) - costs + funding - float(t["net_pnl"])) > TRADE_LOG_TOL:
                bad.append({"run": run.id, "entry_time": t["entry_time"]})
        sc = rep.get("scenarios", {})
        counts = {k: _metrics(v)["total_trades"] for k, v in sc.items()}
        if len(set(counts.values())) > 1:
            scen_bad.append({"run": run.id, "trade_counts": counts})
        for k, m in ((k, _metrics(v)) for k, v in sc.items()):
            if m.get("gross_pnl") is not None and m.get("total_cost") is not None and \
                    abs(m["gross_pnl"] - m["total_cost"] + (m.get("funding_pnl") or 0)
                        - m["net_pnl"]) > 1e-4:
                scen_bad.append({"run": run.id, "scenario": k,
                                 "identity": "net != gross - costs + funding"})
    out.append(result("backtesting", "per-trade net = gross - costs + funding",
                      "PASS" if not bad else "FAIL",
                      runs=len(runs), trades_checked=trades_checked, violations=len(bad),
                      examples=bad[:3]))
    out.append(result("backtesting", "scenario consistency (same paths, identity)",
                      "PASS" if not scen_bad else "FAIL", runs=len(runs), violations=scen_bad[:5]))
    return out


def check_walk_forward(db: Session) -> list[dict]:
    parents = db.query(BacktestRun).filter_by(data_split="WALK_FORWARD", status="COMPLETED").all()
    if not parents:
        return [result("backtesting", "walk-forward windows", "INCONCLUSIVE", runs=0)]
    problems, n_windows = [], 0
    for p in parents:
        ws = db.query(WalkForwardWindow).filter_by(backtest_id=p.id).order_by(
            WalkForwardWindow.window_index).all()
        n_windows += len(ws)
        for w in ws:
            if not (w.train_start < w.train_end == w.test_start < w.test_end):
                problems.append({"run": p.id, "window": w.window_index, "issue": "train/test order"})
        for a, b in zip(ws, ws[1:]):
            if _utc(b.test_start) != _utc(a.test_end):
                problems.append({"run": p.id, "window": b.window_index, "issue": "OOS not contiguous"})
        if ws and _utc(ws[-1].test_end) > _utc(p.end_date):
            problems.append({"run": p.id, "issue": "OOS beyond period end"})
        pooled = _metrics((p.cost_report or {}).get("scenarios", {}).get("NORMAL", {}))
        if pooled and sum(w.test_trades for w in ws) != pooled.get("total_trades"):
            problems.append({"run": p.id, "issue": "pooled trades != sum of window OOS trades",
                             "pooled": pooled.get("total_trades"),
                             "windows": sum(w.test_trades for w in ws)})
    return [result("backtesting", "walk-forward windows contiguous, OOS pooled",
                   "PASS" if not problems else "FAIL", runs=len(parents), windows=n_windows,
                   problems=problems[:5])]


# ── 5/6. paper trading + net PnL ─────────────────────────


def check_paper(db: Session) -> list[dict]:
    trades = db.query(PaperTrade).all()
    if not trades:
        return [result("paper_trading", "paper trade consistency", "INCONCLUSIVE", trades=0)]
    issues = []
    for t in trades:
        if t.status.startswith("CLOSED_"):
            if t.exit_time is None or t.net_pnl is None or t.gross_pnl is None:
                issues.append({"trade": t.trade_uid, "issue": "closed without exit/PnL"})
                continue
            if abs(t.gross_pnl - trade_costs(t) + (t.funding_pnl or 0) - t.net_pnl) > 1e-4:
                issues.append({"trade": t.trade_uid, "issue": "net != gross - costs + funding"})
            if (t.market == "USDM_PERP") != (t.direction == "SHORT"):
                issues.append({"trade": t.trade_uid, "issue": "market does not match direction"})
            if t.total_costs is not None:
                parts = sum(x or 0 for x in (t.total_fees, t.entry_spread_cost, t.exit_spread_cost,
                                             t.entry_slippage_cost, t.exit_slippage_cost,
                                             t.entry_impact_cost, t.exit_impact_cost))
                if abs(parts - t.total_costs) > 1e-4:
                    issues.append({"trade": t.trade_uid, "issue": "cost components != total"})
        elif t.status == "OPEN" and (t.exit_time is not None or t.net_pnl is not None):
            issues.append({"trade": t.trade_uid, "issue": "open trade has exit data"})
        if t.entry_order_uid:
            o = db.query(PaperOrder).filter_by(order_uid=t.entry_order_uid).first()
            if o is None or abs(float(o.filled_qty) - float(t.quantity)) > 1e-9:
                issues.append({"trade": t.trade_uid, "issue": "entry order missing or qty mismatch"})
            elif o.cost_record_id and db.get(TradeCostRecord, o.cost_record_id) is None:
                issues.append({"trade": t.trade_uid, "issue": "cost record missing"})
    dup = db.execute(select(PaperTrade.signal_uid, func.count()).group_by(PaperTrade.signal_uid)
                     .having(func.count() > 1)).all()
    if dup:
        issues.append({"issue": "several trades for one signal", "signals": [d[0] for d in dup][:5]})
    return [result("paper_trading", "paper trade consistency", "PASS" if not issues else "FAIL",
                   trades=len(trades), closed=sum(t.status.startswith("CLOSED_") for t in trades),
                   issues=issues[:5])]


def check_analytics(db: Session) -> list[dict]:
    from app.analytics.trade_metrics import closed_metrics, month_bounds
    closed = closed_trades(db)
    if not closed:
        return [result("monthly_analytics", "monthly sums equal all-time totals", "INCONCLUSIVE",
                       closed_trades=0)]
    total = closed_metrics(closed, None)
    months = sorted({(_utc(t.exit_time).year, _utc(t.exit_time).month) for t in closed})
    net = trades = 0
    for y, m in months:
        mm = closed_metrics(closed_trades(db, *month_bounds(y, m)), None)
        net += mm["net_pnl"] or 0
        trades += mm["closed_trades"]
    ok = trades == total["closed_trades"] and abs(net - (total["net_pnl"] or 0)) < 1e-3
    return [result("monthly_analytics", "monthly sums equal all-time totals",
                   "PASS" if ok else "FAIL", months=len(months), trades=trades,
                   all_time_trades=total["closed_trades"], monthly_net=round(net, 4),
                   all_time_net=total["net_pnl"])]


# ── 12. security ─────────────────────────────────────────


def check_security() -> list[dict]:
    from app.quality_gate.system_validator import scan_for_order_capability
    hits = scan_for_order_capability()
    return [result("security", "no order or fund-movement capability in app code",
                   "PASS" if not hits else "FAIL", hits=hits)]


def run_all(binance_sample: int = 0) -> list[dict]:
    now = datetime.now(timezone.utc)
    db = SessionLocal()
    try:
        checks = (check_candles(db) + check_collection_freshness(db, now)
                  + check_snapshot_cadence(db) + check_backtests(db) + check_walk_forward(db)
                  + check_paper(db) + check_analytics(db) + check_security())
        if binance_sample:
            checks += check_against_binance(db, binance_sample)
        return checks
    finally:
        db.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--binance-sample", type=int, default=0,
                    help="random closed candles per symbol/timeframe to compare with Binance")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    checks = run_all(args.binance_sample)
    if args.json:
        print(json.dumps(checks, indent=2, default=str))
        return
    for c in checks:
        print(f"{c['status']:13} {c['area']:18} {c['check']}")
    print(dict(Counter(c["status"] for c in checks)))


if __name__ == "__main__":
    main()
