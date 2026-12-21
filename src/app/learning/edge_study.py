"""Baseline-free edge study: does each stage of the strategy predict price direction better
than random entries, and by enough to pay the costs?

For the active strategy version over the DEVELOPMENT period only (never the holdout):

- every 1h decision bar is replayed (app.quality_gate.backtester.replay_stages) and tagged
  with the furthest stage reached: TREND (1D trend), PULLBACK (+ 4H pullback) or SIGNAL
  (an actionable proposal). Stages are nested: a SIGNAL bar is also a PULLBACK and TREND bar.
  SIGNAL is counted once per episode (first bar of consecutive signal bars).
- the signed forward return (bps, in the trade direction) at several horizons is compared
  with CONTROLS: N_CONTROLS random decision bars of the same symbol within +-CONTROL_DAYS,
  taken in the same direction. Edge = event return - mean control return, so the market's
  drift in that period is removed.
- uncertainty: weekly means of the edge, moving-block bootstrap (app.learning.stats).
- the edge is compared with the round-trip cost (bps of notional) of the strategy's trades.

Verdict per stage and horizon:
  EDGE_COVERS_COSTS   lower bound > cost
  EDGE_BELOW_COSTS    lower bound > 0, but not above the cost
  NO_EDGE_AFTER_COSTS upper bound < cost (any edge is too small to pay the costs)
  UNCLEAR             otherwise
The result is stored as a LearningInsight (category EDGE_STUDY). Read-only otherwise.
"""

import random
from collections import defaultdict
from datetime import datetime, timedelta, timezone

import numpy as np
import structlog

from app.collector.collector_service import SYMBOLS
from app.database.database import SessionLocal
from app.database.models import BacktestRun, LearningInsight, OHLCVCandle, StrategyConfig
from app.learning import stats

logger = structlog.get_logger()

HORIZONS_H = (4, 24, 72)
N_CONTROLS = 20
CONTROL_DAYS = 15
ALPHA = 0.05            # two-sided 95% interval
BLOCK_WEEKS = 4
N_BOOT = 3000
STAGE_RANK = {"NONE": 0, "TREND": 1, "PULLBACK": 2, "SIGNAL": 3}
GROUPS = ("TREND", "PULLBACK", "SIGNAL")


def classify(lo: float, hi: float, cost: float | None) -> str:
    if cost is not None and lo > cost:
        return "EDGE_COVERS_COSTS"
    if lo > 0:
        return "EDGE_BELOW_COSTS"
    if cost is not None and hi < cost:
        return "NO_EDGE_AFTER_COSTS"
    return "UNCLEAR"


def _signed_bps(direction: str, p0: float, p1: float) -> float:
    s = 1.0 if direction == "LONG" else -1.0
    return s * (p1 / p0 - 1.0) * 1e4


def edge_for_events(events, bars, closes, horizon_h: int, rng: random.Random):
    """events: [(t, direction)], bars: sorted decision times, closes: {decision_time: close}.
    Returns [(t, edge_bps, event_bps, control_bps)]."""
    h = timedelta(hours=horizon_h)
    out = []
    import bisect
    for t, direction in events:
        p0, p1 = closes.get(t), closes.get(t + h)
        if p0 is None or p1 is None:
            continue
        lo = bisect.bisect_left(bars, t - timedelta(days=CONTROL_DAYS))
        hi = bisect.bisect_right(bars, t + timedelta(days=CONTROL_DAYS))
        pool = bars[lo:hi]
        ctrl = []
        for _ in range(N_CONTROLS * 3):
            if len(ctrl) >= N_CONTROLS or not pool:
                break
            c = pool[rng.randrange(len(pool))]
            q0, q1 = closes.get(c), closes.get(c + h)
            if q0 is not None and q1 is not None:
                ctrl.append(_signed_bps(direction, q0, q1))
        if not ctrl:
            continue
        ev = _signed_bps(direction, p0, p1)
        cm = float(np.mean(ctrl))
        out.append((t, ev - cm, ev, cm))
    return out


def summarize(rows, start: datetime, end: datetime, cost_bps: float | None) -> dict:
    if not rows:
        return {"n": 0, "verdict": "UNCLEAR"}
    by_week = defaultdict(list)
    for t, d, _, _ in rows:
        by_week[int((t - start) / stats.WEEK)].append(d)
    weekly = [float(np.mean(v)) for _, v in sorted(by_week.items())]
    boots = stats.block_bootstrap_means(weekly, BLOCK_WEEKS, N_BOOT, seed=1)
    lo, hi = (float(np.quantile(boots, ALPHA / 2)), float(np.quantile(boots, 1 - ALPHA / 2)))
    return {
        "n": len(rows), "weeks": len(weekly),
        "event_bps": round(float(np.mean([r[2] for r in rows])), 2),
        "control_bps": round(float(np.mean([r[3] for r in rows])), 2),
        "edge_bps": round(float(np.mean(weekly)), 2),
        "ci_low_bps": round(lo, 2), "ci_high_bps": round(hi, 2),
        "cost_bps": round(cost_bps, 2) if cost_bps is not None else None,
        "verdict": classify(lo, hi, cost_bps),
    }


def round_trip_cost_bps(db, version: int) -> float | None:
    """Mean round-trip cost / notional (bps) of the version's latest priced backtest trades."""
    runs = (db.query(BacktestRun).filter(BacktestRun.strategy_version == version,
                                         BacktestRun.status == "COMPLETED",
                                         BacktestRun.cost_report.isnot(None))
            .order_by(BacktestRun.id.desc()).limit(8).all())
    vals = []
    for run in runs:
        for t in run.cost_report.get("trades", []):
            notional = float(t["entry_price"]) * float(t["quantity"])
            if notional > 0:
                cost = sum(float(t[k]) for k in ("fees", "spread", "slippage", "impact"))
                vals.append(cost / notional * 1e4)
    return float(np.mean(vals)) if vals else None


def collect(symbol: str, version: int, start: datetime, end: datetime):
    """Replay -> (decision times, {time: close}, {group: [(t, direction)]})."""
    from app.quality_gate.backtester import replay_stages

    seen = []

    def probe(t, stage, direction, close):
        seen.append((t, stage, direction, float(close)))

    replay_stages(symbol, version, start, end, probe)
    seen.sort(key=lambda x: x[0])
    bars = [t for t, *_ in seen]
    closes = {t: c for t, _, _, c in seen}
    groups = {g: [] for g in GROUPS}
    prev_signal = None
    for t, stage, direction, _ in seen:
        rank = STAGE_RANK[stage]
        if rank >= 1:
            groups["TREND"].append((t, direction))
        if rank >= 2:
            groups["PULLBACK"].append((t, direction))
        if rank == 3:
            if not (prev_signal and prev_signal[1] == direction
                    and t - prev_signal[0] <= timedelta(hours=1)):
                groups["SIGNAL"].append((t, direction))
            prev_signal = (t, direction)
    return bars, closes, groups


def run_edge_study(version: int | None = None, start: datetime | None = None,
                   end: datetime | None = None, symbols=SYMBOLS, seed: int = 0,
                   store: bool = True) -> dict:
    from app.learning.experiments import HOLDOUT_START, data_periods

    db = SessionLocal()
    try:
        if version is None:
            version = (db.query(StrategyConfig.version).filter_by(is_active=True)
                       .order_by(StrategyConfig.version.desc()).scalar())
        kind = db.query(StrategyConfig.strategy_type).filter_by(version=version).scalar()
        if kind != "PULLBACK":   # the stage study replays the pullback engine only
            return {"skipped": True, "version": version,
                    "reason": f"edge study covers PULLBACK strategies, v{version} is {kind}"}
        if start is None:
            start = data_periods(db)[0]
        end = min(end or HOLDOUT_START, HOLDOUT_START)       # never the holdout
        cost = round_trip_cost_bps(db, version)
    finally:
        db.close()

    rng = random.Random(seed)
    rows = {(g, h): [] for g in GROUPS for h in HORIZONS_H}
    per_symbol = {}
    for sym in symbols:
        bars, closes, groups = collect(sym, version, start, end)
        per_symbol[sym] = {g: len(v) for g, v in groups.items()}
        for g, events in groups.items():
            for h in HORIZONS_H:
                rows[(g, h)].extend(edge_for_events(events, bars, closes, h, rng))
    results = {g: {f"{h}h": summarize(rows[(g, h)], start, end, cost) for h in HORIZONS_H}
               for g in GROUPS}
    out = {"strategy_version": version, "period_start": start.isoformat(),
           "period_end": end.isoformat(), "round_trip_cost_bps": cost,
           "events_per_symbol": per_symbol, "results": results,
           "method": (f"{N_CONTROLS} random same-direction controls within +-{CONTROL_DAYS} days; "
                      f"weekly means, {BLOCK_WEEKS}-week block bootstrap, 95% interval")}
    if store:
        _store(out, start, end)
    return out


def _store(out: dict, start: datetime, end: datetime) -> None:
    sig = out["results"]["SIGNAL"]
    best = max(sig.values(), key=lambda r: r.get("ci_low_bps", float("-inf")))
    verdicts = {h: r["verdict"] for h, r in sig.items()}
    db = SessionLocal()
    try:
        db.add(LearningInsight(
            run_id=0, category="EDGE_STUDY",
            title=f"Edge study v{out['strategy_version']}: signals vs random entries",
            description=(f"Signal forward return minus random same-direction entries, by horizon: "
                         + ", ".join(f"{h} {r.get('edge_bps')} bps [{r.get('ci_low_bps')}, "
                                     f"{r.get('ci_high_bps')}] -> {r['verdict']}"
                                     for h, r in sig.items())
                         + f". Round-trip cost {out['round_trip_cost_bps'] and round(out['round_trip_cost_bps'], 1)} bps."),
            evidence=out["method"], sample_size=best.get("n", 0),
            confidence="MEDIUM" if best.get("n", 0) >= 300 else "LOW",
            metric_name="signal_edge_bps_best_lower_bound", metric_value=best.get("ci_low_bps"),
            details=out, period_start=start, period_end=end,
            limitations=("Development period only (holdout excluded). Forward returns are "
                         "close-to-close at fixed horizons, not the strategy's stop/target exits. "
                         f"Verdicts: {verdicts}"),
        ))
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    import json
    print(json.dumps(run_edge_study(), indent=1, default=str))
