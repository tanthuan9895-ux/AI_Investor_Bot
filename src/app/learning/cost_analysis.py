"""
Cost analysis for the Learning Engine (Step 5).

Answers, with evidence, the six roadmap questions:
  1. HIGHEST_COST_SYMBOLS        which symbols cost the most to trade
  2. HIGH_SLIPPAGE_CONDITIONS    which market conditions create high slippage
  3. LOW_VOLUME_PROFITABILITY    whether low-volume periods reduce profitability
  4. ORDER_SIZE_IMPACT           whether some order sizes cause excessive impact
  5. CONSERVATIVE_PROFITABILITY  whether the strategy stays profitable under CONSERVATIVE costs
  6. GROSS_CONSUMED_BY_COSTS     whether gross profits are consumed by costs

Sources (each finding says which it used and what kind of data that is):
  - PAPER: closed paper trades priced on OBSERVED order books (Step 4).
  - BACKTEST: the longest completed cost-engine backtest per symbol (Step 3). Spread and
    slippage there are ASSUMED fallbacks, so backtests can never reveal *conditions* of
    slippage — only how assumed costs interact with the strategy's trades.
  - SNAPSHOTS: OBSERVED public order books; reference orders are walked through them to
    measure slippage by size and by market condition.

This module only reads. It never modifies a strategy, thresholds, deployment or trading
mode; recommendations are candidate experiments that a human must approve and validate.
"""

import math
import statistics
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from app.collector.collector_service import SYMBOLS
from app.costs import engine as E
from app.costs.backtest import CandleStats
from app.database.models import (
    MARKET_SPOT,
    BacktestRun,
    MarketSnapshot,
    OHLCVCandle,
    ROLE_CANDIDATE,
    PaperTrade,
    StrategyConfig,
)

REFERENCE_SIZES_USDT = (1_000, 5_000, 10_000, 25_000, 50_000, 100_000)
EXCESSIVE_SLIPPAGE_BPS = 5.0   # half the taker fee (10 bps): beyond this, size itself is a cost driver
MIN_GROUP = 10                 # minimum observations per group to compare groups at all
BPS = 10_000


# ── helpers ──────────────────────────────────────────────


def confidence(n: int, t_stat: float | None = None) -> str:
    """Sample size AND (when two groups are compared) separation of means.

    HIGH needs n >= 100 and |t| >= 2.5; MEDIUM n >= 30 and |t| >= 2 (or no comparison).
    Anything else is LOW. These are heuristics, not p-values from a pre-registered test.
    """
    sep = None if t_stat is None else abs(t_stat)
    if n >= 100 and (sep is None or sep >= 2.5):
        return "HIGH"
    if n >= 30 and (sep is None or sep >= 2.0):
        return "MEDIUM"
    return "LOW"


def welch_t(a: list[float], b: list[float]) -> float | None:
    if len(a) < 2 or len(b) < 2:
        return None
    va, vb = statistics.variance(a), statistics.variance(b)
    se = math.sqrt(va / len(a) + vb / len(b))
    if se == 0:
        return None
    return (statistics.mean(a) - statistics.mean(b)) / se


def terciles(values: list[float]) -> tuple[float, float]:
    s = sorted(values)
    return s[len(s) // 3], s[(2 * len(s)) // 3]


def bucket(v: float, cuts: tuple[float, float]) -> str:
    return "LOW" if v < cuts[0] else ("HIGH" if v >= cuts[1] else "MID")


MIN_SNAPSHOT_SPAN_DAYS = 7     # below this, snapshot-based findings are LOW confidence


def snapshot_windows(snaps: list[dict]) -> int:
    """Independent observations: distinct (symbol, UTC hour) windows. Snapshots inside one
    hour share the same closed-candle conditions and are strongly autocorrelated."""
    return len({(s["symbol"], s["observed_at"].replace(minute=0, second=0, microsecond=0))
                for s in snaps})


def snapshot_confidence(snaps: list[dict], t_stat: float | None = None) -> str:
    if not snaps:
        return "LOW"
    ts = [s["observed_at"] for s in snaps]
    if max(ts) - min(ts) < timedelta(days=MIN_SNAPSHOT_SPAN_DAYS):
        return "LOW"
    return confidence(snapshot_windows(snaps), t_stat)


def _mean(xs):
    return round(statistics.mean(xs), 6) if xs else None


def _median(xs):
    return round(statistics.median(xs), 6) if xs else None


def _utc(dt):
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _period(times) -> dict:
    ts = [t for t in times if t is not None]
    return {"start": min(ts).isoformat() if ts else None, "end": max(ts).isoformat() if ts else None}


@dataclass
class TradeObs:
    source: str          # PAPER / BACKTEST
    symbol: str
    entry_time: datetime
    notional: float
    gross: float
    costs: float
    net: float
    planned_risk: float | None
    slippage_like: float  # slippage + impact (quote)


def finding(key, title, question, answer, *, status="ANSWERED", evidence=None, sample_size=0,
            period=None, symbols=None, limitations=None, conf="LOW", provenance=None) -> dict:
    return {
        "key": key, "title": title, "question": question, "status": status, "answer": answer,
        "evidence": evidence or {}, "sample_size": sample_size,
        "period": period or {"start": None, "end": None}, "symbols": symbols or [],
        "limitations": limitations or [], "confidence": conf if status == "ANSWERED" else "LOW",
        "data_provenance": provenance or [],
    }


# ── data loading ─────────────────────────────────────────


def load_backtest_trades(db: Session) -> tuple[list[TradeObs], dict]:
    """Trades (primary NORMAL scenario log) of the longest completed cost-engine backtest
    per symbol, among the owner's strategy versions (experiment candidates and holdout runs are
    excluded), preferring the active version. Walk-forward parents and their window runs are
    excluded by taking the longest single run.

    Trades entered on or after the experiment holdout start are dropped: the learning loop
    must not see the period that later judges its own hypotheses."""
    from app.learning.experiments import HOLDOUT_START

    active = db.query(StrategyConfig.version).filter_by(is_active=True).scalar()
    obs, runs = [], {}
    for sym in SYMBOLS:
        cand_versions = [v for (v,) in db.query(StrategyConfig.version).filter_by(role=ROLE_CANDIDATE)]
        candidates = (db.query(BacktestRun)
                      .filter(BacktestRun.symbol == sym, BacktestRun.status == "COMPLETED",
                              BacktestRun.cost_report.isnot(None),
                              BacktestRun.strategy_version.notin_(cand_versions),
                              BacktestRun.data_split.notin_(("WALK_FORWARD", "HOLDOUT"))).all())
        if not candidates:
            continue
        run = max(candidates, key=lambda r: (r.strategy_version == active,
                                             r.end_date - r.start_date, r.id))
        runs[sym] = run
        for t in run.cost_report.get("trades", []):
            if _utc(datetime.fromisoformat(t["entry_time"])) >= HOLDOUT_START:
                continue
            net, r = float(t["net_pnl"]), float(t["r_multiple"])
            costs = sum(float(t[k]) for k in ("fees", "spread", "slippage", "impact"))
            obs.append(TradeObs(
                "BACKTEST", sym, datetime.fromisoformat(t["entry_time"]),
                float(t["entry_price"]) * float(t["quantity"]), float(t["gross_pnl"]), costs, net,
                (net / r) if r else None, float(t["slippage"]) + float(t["impact"])))
    return obs, runs


def load_paper_trades(db: Session) -> list[TradeObs]:
    out = []
    for t in (db.query(PaperTrade).filter(PaperTrade.status.like("CLOSED_%"),
                                          PaperTrade.total_costs.isnot(None)).all()):
        slip = sum(x or 0 for x in (t.entry_slippage_cost, t.entry_impact_cost,
                                    t.exit_slippage_cost, t.exit_impact_cost))
        out.append(TradeObs("PAPER", t.symbol, _utc(t.entry_time), t.notional_usdt,
                            t.gross_pnl or 0.0, t.total_costs or 0.0, t.net_pnl or 0.0,
                            t.planned_risk_usdt, slip))
    return out


def _candle_stats(db: Session, symbol: str, start: datetime, end: datetime) -> CandleStats:
    rows = (db.query(OHLCVCandle)
            .filter(OHLCVCandle.symbol == symbol, OHLCVCandle.timeframe == "1h",
                    OHLCVCandle.is_closed.is_(True),
                    OHLCVCandle.open_time >= start - timedelta(days=3),
                    OHLCVCandle.open_time <= end).all())
    return CandleStats(rows, "1h", 20)


# ── order book walk for reference sizes (OBSERVED) ───────


def slippage_bps_for_size(snap: MarketSnapshot, notional: float, side: str = "BUY") -> float | None:
    """Half-spread + depth slippage (bps of mid) to fill `notional` USDT. None if too deep."""
    book = E.OrderBook.from_levels(snap.bids, snap.asks)
    qty = Decimal(str(notional)) / book.mid
    levels, touch = (book.asks, book.best_ask) if side == "BUY" else (book.bids, book.best_bid)
    filled, vwap, _ = E.walk_book(levels, qty, side)
    if vwap is None or filled < qty:
        return None
    return float(abs(vwap - book.mid) / book.mid * BPS)


def load_snapshot_observations(db: Session, since: datetime | None = None) -> list[dict]:
    q = (db.query(MarketSnapshot).filter(MarketSnapshot.market == MARKET_SPOT)
         .order_by(MarketSnapshot.observed_at))
    if since:
        q = q.filter(MarketSnapshot.observed_at >= since)
    snaps = q.all()
    by_sym: dict[str, list] = {}
    for s in snaps:
        by_sym.setdefault(s.symbol, []).append(s)
    out = []
    for sym, rows in by_sym.items():
        stats = _candle_stats(db, sym, _utc(rows[0].observed_at), _utc(rows[-1].observed_at))
        for s in rows:
            st = stats.at(_utc(s.observed_at))
            out.append({
                "symbol": sym, "observed_at": _utc(s.observed_at),
                "spread_bps": float(s.spread_bps), "hour_utc": _utc(s.observed_at).hour,
                "sigma": float(st.sigma_bar) if st.sigma_bar is not None else None,
                "volume": float(st.avg_quote_volume_bar) if st.avg_quote_volume_bar else None,
                "slip": {n: slippage_bps_for_size(s, n) for n in REFERENCE_SIZES_USDT},
            })
    return out


# ── the six analyses ─────────────────────────────────────


def highest_cost_symbols(trades: list[TradeObs], snaps: list[dict]) -> dict:
    rows = {}
    for sym in SYMBOLS:
        tr = [t for t in trades if t.symbol == sym and t.notional > 0]
        sp = [s["spread_bps"] for s in snaps if s["symbol"] == sym]
        if not tr and not sp:
            continue
        cost_bps = [t.costs / t.notional * BPS for t in tr]
        cost_r = [t.costs / t.planned_risk for t in tr if t.planned_risk]
        rows[sym] = {
            "trades": len(tr),
            "avg_round_trip_cost_bps": _mean(cost_bps),
            "avg_cost_per_trade_r": _mean(cost_r),
            "observed_spread_bps_median": _median(sp),
            "snapshots": len(sp),
        }
    if not rows:
        return finding("HIGHEST_COST_SYMBOLS", "Trading cost by symbol",
                       "Which symbols have the highest trading costs?", "No cost data yet.",
                       status="INSUFFICIENT_DATA",
                       limitations=["No priced trades and no order book snapshots recorded."])
    rank_key = lambda s: (rows[s]["avg_cost_per_trade_r"] if rows[s]["avg_cost_per_trade_r"] is not None  # noqa: E731
                          else -1)
    ranked = sorted(rows, key=rank_key, reverse=True)
    spread_rank = sorted([s for s in rows if rows[s]["observed_spread_bps_median"] is not None],
                         key=lambda s: rows[s]["observed_spread_bps_median"], reverse=True)
    n = sum(r["trades"] for r in rows.values())
    top = ranked[0]
    answer = (f"Per trade in R, {top} is the most expensive "
              f"({rows[top]['avg_cost_per_trade_r']} R per round trip). ")
    if spread_rank:
        answer += (f"By observed quoted spread, {spread_rank[0]} is widest "
                   f"({rows[spread_rank[0]]['observed_spread_bps_median']} bps median) and "
                   f"{spread_rank[-1]} tightest ({rows[spread_rank[-1]]['observed_spread_bps_median']} bps).")
    lim = ["Backtest spread/slippage are ASSUMED fallbacks (identical bps for every symbol); "
           "per-symbol differences in backtest cost bps come from fees and the impact model only.",
           "Cost in R depends on stop distance (ATR), so it mixes cost and volatility."]
    if any(r["snapshots"] for r in rows.values()):
        lim.append("Observed spreads cover only the period since snapshot recording started.")
    return finding(
        "HIGHEST_COST_SYMBOLS", "Trading cost by symbol",
        "Which symbols have the highest trading costs?", answer,
        evidence={"by_symbol": rows, "ranking_by_cost_r": ranked, "ranking_by_observed_spread": spread_rank,
                  "trade_confidence": confidence(n), "snapshot_confidence": snapshot_confidence(snaps),
                  "snapshot_period": _period([s["observed_at"] for s in snaps])},
        sample_size=n + sum(r["snapshots"] for r in rows.values()),
        period=_period([t.entry_time for t in trades] + [s["observed_at"] for s in snaps]),
        symbols=list(rows), limitations=lim, conf=confidence(n),
        provenance=sorted({t.source for t in trades} | ({"SNAPSHOTS(OBSERVED)"} if snaps else set())))


def high_slippage_conditions(snaps: list[dict], size_usdt: int = 25_000) -> dict:
    """Observed slippage for a reference order vs. volatility, volume and hour (per symbol)."""
    usable = [s for s in snaps if s["slip"].get(size_usdt) is not None and s["sigma"] is not None
              and s["volume"] is not None]
    windows = snapshot_windows(usable)
    insufficient_lim = ["Only OBSERVED order books can show slippage conditions; backtest "
                        "slippage is an assumed constant.",
                        "Snapshots in the same hour share one set of closed-candle conditions, so "
                        "independent observations = distinct (symbol, hour) windows."]
    if windows < 3 * MIN_GROUP:
        return finding("HIGH_SLIPPAGE_CONDITIONS", "Slippage vs market conditions",
                       "Which market conditions create high slippage?",
                       f"Not enough observed market conditions yet: {len(usable)} usable snapshots "
                       f"in {windows} distinct hourly windows; need {3 * MIN_GROUP} windows.",
                       status="INSUFFICIENT_DATA", sample_size=len(usable),
                       period=_period([s["observed_at"] for s in usable]),
                       symbols=sorted({s["symbol"] for s in usable}), limitations=insufficient_lim)
    groups = {"volatility": {}, "volume": {}}
    tstats = {}
    for dim, key in (("volatility", "sigma"), ("volume", "volume")):
        per = {"LOW": [], "MID": [], "HIGH": []}
        for sym in {s["symbol"] for s in usable}:   # terciles within each symbol
            rows = [s for s in usable if s["symbol"] == sym]
            if len(rows) < 3:
                continue
            cuts = terciles([r[key] for r in rows])
            for r in rows:
                per[bucket(r[key], cuts)].append(r["slip"][size_usdt])
        groups[dim] = {k: {"n": len(v), "mean_slippage_bps": _mean(v)} for k, v in per.items()}
        tstats[dim] = welch_t(per["HIGH"], per["LOW"])
    if any(groups[d][k]["n"] < MIN_GROUP for d in groups for k in ("LOW", "HIGH")):
        return finding("HIGH_SLIPPAGE_CONDITIONS", "Slippage vs market conditions",
                       "Which market conditions create high slippage?",
                       "Market conditions observed so far are too uniform to form LOW/HIGH groups "
                       f"of at least {MIN_GROUP} snapshots.",
                       status="INSUFFICIENT_DATA", sample_size=len(usable),
                       evidence={"by_volatility_tercile": groups["volatility"],
                                 "by_volume_tercile": groups["volume"]},
                       period=_period([s["observed_at"] for s in usable]),
                       symbols=sorted({s["symbol"] for s in usable}), limitations=insufficient_lim)
    by_hour = {}
    for s in usable:
        by_hour.setdefault(s["hour_utc"], []).append(s["slip"][size_usdt])
    hours = {h: {"n": len(v), "mean_slippage_bps": _mean(v)} for h, v in sorted(by_hour.items())}
    worst_hours = sorted((h for h in hours if hours[h]["n"] >= MIN_GROUP),
                         key=lambda h: hours[h]["mean_slippage_bps"], reverse=True)[:3]
    parts = []
    for dim in ("volatility", "volume"):
        g, t = groups[dim], tstats[dim]
        if g["HIGH"]["mean_slippage_bps"] is not None and g["LOW"]["mean_slippage_bps"] is not None:
            parts.append(f"{dim}: HIGH {g['HIGH']['mean_slippage_bps']} vs LOW "
                         f"{g['LOW']['mean_slippage_bps']} bps (t={None if t is None else round(t, 2)})")
    answer = (f"Observed slippage for a {size_usdt:,} USDT market order: " + "; ".join(parts) + ". "
              + (f"Costliest UTC hours: {worst_hours}." if worst_hours else ""))
    best_t = max((abs(t) for t in tstats.values() if t is not None), default=None)
    return finding(
        "HIGH_SLIPPAGE_CONDITIONS", "Slippage vs market conditions",
        "Which market conditions create high slippage?", answer,
        evidence={"reference_order_usdt": size_usdt, "by_volatility_tercile": groups["volatility"],
                  "by_volume_tercile": groups["volume"], "welch_t_high_vs_low": tstats,
                  "by_hour_utc": hours, "independent_hourly_windows": windows},
        sample_size=len(usable), period=_period([s["observed_at"] for s in usable]),
        symbols=sorted({s["symbol"] for s in usable}),
        limitations=["Terciles are within each symbol, from 1h candles closed at the snapshot time.",
                     "Snapshots are 5 minutes apart and consecutive ones are not independent; "
                     "t-statistics overstate certainty.",
                     f"Confidence is LOW until snapshots span >= {MIN_SNAPSHOT_SPAN_DAYS} days; a "
                     "short recording period covers few market regimes."],
        conf=snapshot_confidence(usable, best_t),
        provenance=["SNAPSHOTS(OBSERVED)", "CANDLES(OBSERVED)"])


def low_volume_profitability(db: Session, trades: list[TradeObs]) -> dict:
    usable = [t for t in trades if t.planned_risk]
    if len(usable) < 3 * MIN_GROUP:
        return finding("LOW_VOLUME_PROFITABILITY", "Profitability in low-volume periods",
                       "Do low-volume periods reduce strategy profitability?",
                       f"Not enough priced trades ({len(usable)}; need {3 * MIN_GROUP}).",
                       status="INSUFFICIENT_DATA", sample_size=len(usable))
    per = {"LOW": [], "MID": [], "HIGH": []}
    gross_per = {"LOW": [], "MID": [], "HIGH": []}
    for sym in {t.symbol for t in usable}:
        rows = [t for t in usable if t.symbol == sym]
        stats = _candle_stats(db, sym, min(r.entry_time for r in rows), max(r.entry_time for r in rows))
        vols = [(r, stats.at(r.entry_time).avg_quote_volume_bar) for r in rows]
        vols = [(r, float(v)) for r, v in vols if v]
        if len(vols) < 3:
            continue
        cuts = terciles([v for _, v in vols])
        for r, v in vols:
            b = bucket(v, cuts)
            per[b].append(r.net / r.planned_risk)
            gross_per[b].append(r.gross / r.planned_risk)
    groups = {k: {"n": len(per[k]), "net_expectancy_r": _mean(per[k]),
                  "gross_expectancy_r": _mean(gross_per[k])} for k in per}
    t = welch_t(per["LOW"], per["HIGH"])
    n = sum(len(v) for v in per.values())
    lo, hi = groups["LOW"]["net_expectancy_r"], groups["HIGH"]["net_expectancy_r"]
    worse = lo is not None and hi is not None and lo < hi
    answer = (f"Net expectancy in the lowest-volume tercile is {lo} R vs {hi} R in the highest "
              f"(t={None if t is None else round(t, 2)}): low volume "
              f"{'looks worse' if worse else 'does not look worse'}"
              f"{'' if confidence(n, t) != 'LOW' else ', but the difference is not reliable'}.")
    return finding(
        "LOW_VOLUME_PROFITABILITY", "Profitability in low-volume periods",
        "Do low-volume periods reduce strategy profitability?", answer,
        evidence={"by_volume_tercile": groups, "welch_t_low_vs_high": t,
                  "volume_measure": "mean 1h quote volume of the 20 bars closed before entry"},
        sample_size=n, period=_period([r.entry_time for r in usable]),
        symbols=sorted({r.symbol for r in usable}),
        limitations=["Backtest trades use ASSUMED spread/slippage, so volume affects their cost only "
                     "through the impact model; the comparison mostly reflects the signal's edge.",
                     "Terciles are within each symbol."],
        conf=confidence(n, t), provenance=sorted({r.source for r in usable}))


def order_size_impact(snaps: list[dict], trades: list[TradeObs]) -> dict:
    if len(snaps) < MIN_GROUP:
        return finding("ORDER_SIZE_IMPACT", "Order size vs slippage / impact",
                       "Do certain order sizes cause excessive market impact?",
                       f"Not enough observed order books yet ({len(snaps)}).",
                       status="INSUFFICIENT_DATA", sample_size=len(snaps))
    table, threshold = {}, {}
    for sym in sorted({s["symbol"] for s in snaps}):
        rows = [s for s in snaps if s["symbol"] == sym]
        table[sym] = {}
        for n in REFERENCE_SIZES_USDT:
            vals = [r["slip"][n] for r in rows if r["slip"][n] is not None]
            beyond = sum(1 for r in rows if r["slip"][n] is None)
            table[sym][n] = {"median_bps": _median(vals), "p90_bps": (round(sorted(vals)[int(0.9 * (len(vals) - 1))], 6) if vals else None),
                             "snapshots_beyond_visible_depth": beyond}
        excessive = [n for n in REFERENCE_SIZES_USDT
                     if (table[sym][n]["median_bps"] is None) or table[sym][n]["median_bps"] > EXCESSIVE_SLIPPAGE_BPS]
        threshold[sym] = excessive[0] if excessive else None
    typical = {sym: _median([t.notional for t in trades if t.symbol == sym]) for sym in table}
    flagged = [s for s in table if threshold[s] is not None and typical.get(s) and typical[s] >= threshold[s]]
    answer = ("Smallest reference size whose median slippage exceeds "
              f"{EXCESSIVE_SLIPPAGE_BPS} bps (or the visible 50-level book): "
              + ", ".join(f"{s}: {threshold[s] if threshold[s] else '> ' + str(REFERENCE_SIZES_USDT[-1])}"
                          for s in table) + ". "
              + (f"Typical strategy position sizes reach that level on {flagged}."
                 if flagged else "Typical strategy position sizes stay below it."))
    return finding(
        "ORDER_SIZE_IMPACT", "Order size vs slippage / impact",
        "Do certain order sizes cause excessive market impact?", answer,
        evidence={"slippage_bps_by_size": table, "excessive_from_usdt": threshold,
                  "typical_position_notional_usdt": typical, "threshold_bps": EXCESSIVE_SLIPPAGE_BPS},
        sample_size=len(snaps), period=_period([s["observed_at"] for s in snaps]),
        symbols=sorted(table),
        limitations=["Only the top 50 levels are recorded: larger orders are reported as beyond "
                     "visible depth, not priced.",
                     "Visible depth understates true liquidity (hidden/replenishing orders) and "
                     "ignores the impact of the order itself on later quotes.",
                     f"Confidence is LOW until snapshots span >= {MIN_SNAPSHOT_SPAN_DAYS} days."],
        conf=snapshot_confidence(snaps), provenance=["SNAPSHOTS(OBSERVED)"])


def conservative_profitability(runs: dict) -> dict:
    if not runs:
        return finding("CONSERVATIVE_PROFITABILITY", "Profitability under conservative costs",
                       "Does the strategy remain profitable after conservative cost assumptions?",
                       "No cost-engine backtest has been run yet.", status="INSUFFICIENT_DATA")
    rows, n = {}, 0
    for sym, run in runs.items():
        sc = run.cost_report["scenarios"]
        m = {k: sc[k]["metrics"] for k in ("NO_COSTS", "NORMAL", "CONSERVATIVE") if k in sc}
        be = run.cost_report.get("sensitivity", {}).get("break_even", {})
        rows[sym] = {"backtest_id": run.id, "trades": m["CONSERVATIVE"]["total_trades"],
                     **{f"{k.lower()}_net_pnl": v["net_pnl"] for k, v in m.items()},
                     **{f"{k.lower()}_pf": v["profit_factor"] for k, v in m.items()},
                     "conservative_expectancy_r": m["CONSERVATIVE"]["expectancy_r"],
                     "break_even": be.get("status"),
                     "break_even_round_trip_bps": be.get("break_even_round_trip_cost_bps")}
        n += m["CONSERVATIVE"]["total_trades"]
    profitable = [s for s, r in rows.items() if (r["conservative_net_pnl"] or 0) > 0]
    answer = (f"Profitable under CONSERVATIVE costs on {len(profitable)}/{len(rows)} symbols"
              + (f" ({profitable})" if profitable else "") + ". "
              + "Break-even status: " + ", ".join(f"{s}={r['break_even']}" for s, r in rows.items()) + ".")
    runs_l = list(runs.values())
    return finding(
        "CONSERVATIVE_PROFITABILITY", "Profitability under conservative costs",
        "Does the strategy remain profitable after conservative cost assumptions?", answer,
        evidence={"by_symbol": rows}, sample_size=n,
        period={"start": min(r.start_date for r in runs_l).isoformat(),
                "end": max(r.end_date for r in runs_l).isoformat()},
        symbols=sorted(rows),
        limitations=["Backtest costs use ASSUMED spread/slippage and unconfirmed fee rates.",
                     "In-sample full-period backtests; see walk-forward runs for out-of-sample.",
                     "Strategy version of each run: " + ", ".join(
                         f"{s}=v{r.strategy_version}" for s, r in runs.items())],
        conf=confidence(n), provenance=["BACKTEST"])


def gross_consumed(trades: list[TradeObs]) -> dict:
    if not trades:
        return finding("GROSS_CONSUMED_BY_COSTS", "Gross profit consumed by costs",
                       "Are gross profits being consumed by trading costs?", "No priced trades yet.",
                       status="INSUFFICIENT_DATA")
    rows = {}
    for src in sorted({t.source for t in trades}):
        for sym in SYMBOLS:
            tr = [t for t in trades if t.source == src and t.symbol == sym]
            if not tr:
                continue
            g, c = sum(t.gross for t in tr), sum(t.costs for t in tr)
            rows.setdefault(src, {})[sym] = {
                "trades": len(tr), "gross_pnl": round(g, 4), "total_costs": round(c, 4),
                "net_pnl": round(g - c, 4),
                "costs_pct_of_gross": round(c / g * 100, 2) if g > 0 else None,
                "verdict": ("NO_GROSS_EDGE" if g <= 0 else
                            "CONSUMED" if c >= g else "PARTLY_CONSUMED" if c >= 0.5 * g else "MINOR"),
            }
    flat = [(src, s, r) for src, d in rows.items() for s, r in d.items()]
    consumed = [f"{s}({src})" for src, s, r in flat if r["verdict"] in ("CONSUMED", "NO_GROSS_EDGE")]
    answer = (f"Costs wipe out or exceed gross profit on {len(consumed)}/{len(flat)} symbol-source "
              f"pairs: {consumed}." if consumed else "Costs consume less than all of gross profit everywhere.")
    return finding(
        "GROSS_CONSUMED_BY_COSTS", "Gross profit consumed by costs",
        "Are gross profits being consumed by trading costs?", answer,
        evidence={"by_source_and_symbol": rows}, sample_size=len(trades),
        period=_period([t.entry_time for t in trades]), symbols=sorted({t.symbol for t in trades}),
        limitations=["Gross is measured at mid/reference prices; NO_GROSS_EDGE means the signal "
                     "loses before any cost."],
        conf=confidence(len(trades)), provenance=sorted({t.source for t in trades}))


# ── recommendations (candidate experiments only) ─────────


def recommendations(findings: dict) -> list[dict]:
    """Candidate experiments derived from findings. Never applied automatically."""
    recs = []

    def rec(f, title, description, change_type, proposed, validation, extra_limits=()):
        recs.append({
            "title": title, "description": description, "change_type": change_type,
            "proposed_change": proposed, "finding_key": f["key"],
            "evidence": {"answer": f["answer"], **f["evidence"]},
            "sample_size": f["sample_size"], "period": f["period"], "symbols": f["symbols"],
            "limitations": list(f["limitations"]) + list(extra_limits),
            "confidence": f["confidence"], "validation_experiment": validation,
        })

    g = findings["GROSS_CONSUMED_BY_COSTS"]
    if g["status"] == "ANSWERED" and "Costs wipe out" in g["answer"] and g["sample_size"] >= 20:
        rec(g, "Experiment: reduce cost per unit of risk",
            "Costs consume or exceed gross profit. With 1.5xATR(1h) stops, a round trip costs a "
            "large fraction of 1R. A variant with wider stops (fewer, larger moves per unit of "
            "cost) should be tested as a NEW strategy version.",
            "EXPERIMENT",
            "Create a candidate version with stop = 2.5 x ATR(4h) and the same R:R; do not modify "
            "the active version.",
            "Backtest the candidate on all 4 symbols over the same period under NORMAL and "
            "CONSERVATIVE costs, then rolling walk-forward (3m train / 1m test). Accept only if "
            "pooled out-of-sample expectancy after CONSERVATIVE costs is > 0 with >= 100 OOS "
            "trades, and it beats the current version's OOS expectancy.",
            ["The specific stop multiple is a hypothesis, not an optimized value."])
    c = findings["CONSERVATIVE_PROFITABILITY"]
    if c["status"] == "ANSWERED":
        no_edge = [s for s, r in c["evidence"]["by_symbol"].items() if r["break_even"] == "NO_GROSS_EDGE"]
        if no_edge and c["sample_size"] >= 20:
            rec(c, "Experiment: re-examine signal edge before costs",
                f"The strategy has no gross edge on {no_edge} even with zero costs; cost "
                "reduction alone cannot make it profitable there.",
                "EXPERIMENT",
                "Keep paper trading the current version for observation only; study entry "
                "conditions (trend filter, pullback depth) in a research notebook / candidate version.",
                "Any candidate must show positive NO_COSTS and CONSERVATIVE expectancy in a "
                "walk-forward OOS test on each symbol separately before paper deployment.")
    s = findings["ORDER_SIZE_IMPACT"]
    if s["status"] == "ANSWERED":
        th, typ = s["evidence"]["excessive_from_usdt"], s["evidence"]["typical_position_notional_usdt"]
        hit = [sym for sym in th if th[sym] and typ.get(sym) and typ[sym] >= th[sym]]
        if hit:
            rec(s, f"Experiment: cap position notional on {hit}",
                "Typical position sizes reach the size where observed slippage exceeds "
                f"{EXCESSIVE_SLIPPAGE_BPS} bps.",
                "EXPERIMENT", f"Test a per-symbol notional cap below {[th[x] for x in hit]} USDT.",
                "Re-run paper and backtests with the cap; compare cost per trade and expectancy "
                "over >= 50 trades per symbol.")
    v = findings["LOW_VOLUME_PROFITABILITY"]
    if (v["status"] == "ANSWERED" and v["confidence"] != "LOW"
            and "looks worse" in v["answer"]):
        rec(v, "Experiment: minimum volume filter",
            "Low-volume entries show worse net expectancy than high-volume entries.",
            "EXPERIMENT", "Candidate version skipping entries in the lowest volume tercile.",
            "Walk-forward OOS comparison of candidate vs current; require improvement in "
            "expectancy after CONSERVATIVE costs with >= 100 OOS trades.")
    h = findings["HIGHEST_COST_SYMBOLS"]
    if h["status"] == "ANSWERED":
        sp = h["evidence"]["by_symbol"]
        spreads = {k: r["observed_spread_bps_median"] for k, r in sp.items()
                   if r["observed_spread_bps_median"] is not None}
        if spreads and max(spreads.values()) > 1.0:
            worst = max(spreads, key=spreads.get)
            rec(h, "Calibrate per-symbol fallback spread",
                f"Observed spreads differ widely by symbol ({spreads}); the single fallback "
                "half-spread used in backtests misstates costs for some symbols.",
                "COST_MODEL",
                "Add per-symbol cost assumption sets calibrated from >= 2 weeks of snapshots "
                f"(e.g. {worst} wider than BTC/ETH).",
                "Compare backtest cost-per-trade with paper cost-per-trade on the same symbols "
                "after calibration; differences should shrink.",
                ["Based on order book snapshots only; confidence reflects their span and count."])
            recs[-1]["confidence"] = h["evidence"]["snapshot_confidence"]
            recs[-1]["sample_size"] = sum(r["snapshots"] for r in sp.values())
            recs[-1]["period"] = h["evidence"]["snapshot_period"]
    return recs


# ── orchestration ────────────────────────────────────────


def run_cost_analysis(db: Session, snapshot_days: int = 30) -> dict:
    since = datetime.now(timezone.utc) - timedelta(days=snapshot_days)
    bt_trades, runs = load_backtest_trades(db)
    paper = load_paper_trades(db)
    trades = bt_trades + paper
    snaps = load_snapshot_observations(db, since)
    found = [
        highest_cost_symbols(trades, snaps),
        high_slippage_conditions(snaps),
        low_volume_profitability(db, trades),
        order_size_impact(snaps, trades),
        conservative_profitability(runs),
        gross_consumed(trades),
    ]
    by_key = {f["key"]: f for f in found}
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "sources": {"backtest_runs": {s: r.id for s, r in runs.items()},
                    "backtest_trades": len(bt_trades), "paper_closed_trades": len(paper),
                    "order_book_snapshots": len(snaps), "snapshot_window_days": snapshot_days},
        "findings": found,
        "recommendations": recommendations(by_key),
        "guarantees": "Read-only analysis. Nothing here changes the active strategy, thresholds, "
                      "deployment or trading mode; recommendations are PENDING experiments.",
    }

