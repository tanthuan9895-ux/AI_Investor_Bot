"""Automatic strategy experiments (backtests only — never changes the active strategy).

Owner decision (2026-12-21): proposals that carry a machine-runnable experiment spec are
approved automatically *for experimentation*, because the system is still learning. Only
when an experiment is VALIDATED does the system ask the owner — with a STRATEGY_REWRITE
proposal — whether to adopt it as a new strategy. Adoption is always manual: candidate
versions are created with the candidate role, and the database refuses an active candidate.

Protocol v2 (after the 2026-12-21 review; candidate = active owner version + overrides):

- Data split is FIXED in calendar time. Development = [first data + warm-up, HOLDOUT_START);
  holdout = [HOLDOUT_START, data end). Insight analyses (cost_analysis) never read trades
  on or after HOLDOUT_START, so the holdout stays unseen by the learning loop.
- Development: one backtest per symbol over the whole development period (nothing is
  fitted, so every month is out-of-sample), candidate and baseline, CONSERVATIVE costs.
  Evidence is PAIRED and measured on calendar weeks (app.learning.stats): weekly R summed
  over all symbols, candidate minus baseline, moving-block bootstrap. Criteria:
  trades >= MIN_DEV_TRADES, candidate net R > 0, lower bound of the weekly difference > 0
  at alpha = ALPHA / experiments tried (Bonferroni), candidate positive in at least
  MIN_POSITIVE_PERIOD_SHARE of calendar quarters and on MIN_POSITIVE_SYMBOLS symbols.
  Losing candidates are REJECTED even with few trades; few trades but positive ->
  INCONCLUSIVE.
- Holdout, only for candidates that pass development: trades >= HOLDOUT_MIN_TRADES,
  candidate net R > 0 and the paired weekly lower bound > 0 at alpha = ALPHA / holdout
  looks so far. Every look is counted (holdout ledger).
- A spec (+ protocol version) is tested once, whatever the baseline, so a hypothesis does
  not get another chance at the holdout because the baseline changed.
- Hypotheses come from learning proposals (SPEC_BY_TITLE) or from the PRE-REGISTERED list
  below, written down with their rationale before any of them was run on this protocol.
"""

import hashlib
import json
from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.collector.collector_service import SYMBOLS
from app.database.database import SessionLocal
from app.database.models import (
    BacktestRun,
    CostAssumptionSet,
    FeeSchedule,
    Indicator,
    OHLCVCandle,
    ROLE_CANDIDATE,
    ROLE_OWNER,
    StrategyConfig,
    StrategyExperiment,
    StrategyProposal,
    SystemEvent,
)
from app.learning import stats

logger = structlog.get_logger()

AUTO_REVIEWER = "auto:experiment-policy"
AUTO_NOTE = "Backtest experiment only; adopting a strategy needs the owner."

PROTOCOL = 2
HOLDOUT_START = datetime(2026, 7, 1, tzinfo=timezone.utc)   # fixed; never moves
HOLDOUT_DAYS = None       # kept for API compatibility: the holdout is calendar-fixed now
WARMUP_DAYS = 42          # 4h EMA200 needs ~34 days of 4h bars before the first decision
MIN_DEV_DAYS = 365
SCENARIO = "CONSERVATIVE"
ALPHA = 0.05
BLOCK_WEEKS = 4
N_BOOT = 5000
MIN_DEV_TRADES = 100
MIN_OOS_TRADES = MIN_DEV_TRADES        # API compatibility
MIN_PROFIT_FACTOR = None               # replaced by the paired weekly test
MIN_POSITIVE_SYMBOLS = 3
MIN_POSITIVE_PERIOD_SHARE = 0.5
HOLDOUT_MIN_TRADES = 20
MAX_EXPERIMENTS_PER_RUN = 3
STALE_RUNNING = timedelta(hours=6)

# name -> (type, allowed values or (min, max))
ALLOWED_OVERRIDES = {
    "stop_atr_multiplier": (float, (1.0, 4.0)),
    "stop_atr_timeframe": (str, ("1h", "4h")),
    "min_reward_risk_ratio": (float, (1.5, 4.0)),
    "watchlist_below": (float, (50.0, 90.0)),
    "strong_above": (float, (60.0, 95.0)),
    "min_volume_ratio": (float, (0.5, 2.0)),
    "allow_short": (bool, (True, False)),
    "cooldown_hours": (int, (1, 168)),
    "max_hold_hours": (int, (6, 240)),
}

# Runnable specs for the proposals the learning engine can generate. "Experiment: minimum
# volume filter" is deliberately absent: its finding is about absolute 20-bar quote volume,
# which min_volume_ratio (a relative 1h ratio) does not test; it waits for the owner.
SPEC_BY_TITLE = {
    "Experiment: reduce cost per unit of risk":
        {"overrides": {"stop_atr_multiplier": 2.5, "stop_atr_timeframe": "4h"}},
    "Raise minimum signal score threshold": {"overrides": {"watchlist_below": 65.0}},
    "Test minimum volume ratio filter": {"overrides": {"min_volume_ratio": 1.0}},
}

# Pre-registered hypotheses (registered 2026-12-21, before any was run on protocol v2).
# Fixed values, no tuning: each one counts toward the multiple-testing correction.
PREREGISTERED = [
    {"id": "H1", "spec": {"overrides": {"cooldown_hours": 24}},
     "rationale": "69% of re-entries happen within 1h of the previous exit; churn pays "
                  "round-trip costs without new information. Wait one day."},
    {"id": "H2", "spec": {"overrides": {"cooldown_hours": 72}},
     "rationale": "Same as H1 with a longer pause (about one 4H pullback cycle)."},
    {"id": "H3", "spec": {"overrides": {"max_hold_hours": 48}},
     "rationale": "A pullback entry should work quickly; trades that drift tie up risk "
                  "and pay funding. Exit after two days."},
    {"id": "H4", "spec": {"overrides": {"allow_short": False}},
     "rationale": "75% of 2026 trades were SHORT in one regime; test whether the LONG side "
                  "alone carries the edge over several regimes."},
    {"id": "H5", "spec": {"overrides": {"stop_atr_multiplier": 2.5, "stop_atr_timeframe": "4h"}},
     "rationale": "Costs are ~0.3R per trade with a 1.5x ATR(1h) stop; a wider stop "
                  "lowers cost per R (cost-analysis finding)."},
    {"id": "H6", "spec": {"overrides": {"cooldown_hours": 24, "stop_atr_multiplier": 2.5,
                                        "stop_atr_timeframe": "4h"}},
     "rationale": "H1 + H5: fewer, wider trades, both aimed at the cost drag."},
]

COPIED = ("paper_equity", "risk_per_trade_pct", "max_concurrent_positions",
          "min_reward_risk_ratio", "allow_short", "maker_fee_pct", "taker_fee_pct",
          "slippage_pct", "reject_below", "watchlist_below", "strong_above", "weight_trend",
          "weight_pullback", "weight_momentum", "weight_volume", "weight_rr",
          "stop_atr_multiplier", "stop_atr_timeframe", "min_volume_ratio", "max_position_pct",
          "cooldown_hours", "max_hold_hours")


class SpecError(ValueError):
    pass


def _utc(dt):
    return dt if dt is None or dt.tzinfo else dt.replace(tzinfo=timezone.utc)


# ── Specs ────────────────────────────────────────────────


def normalize_spec(spec: dict | None) -> dict:
    """Validated {"overrides": {...}} with canonical types; raises SpecError."""
    if not isinstance(spec, dict) or not isinstance(spec.get("overrides"), dict) \
            or not spec["overrides"]:
        raise SpecError("spec must be {'overrides': {param: value, ...}} with at least one override")
    out = {}
    for name, value in spec["overrides"].items():
        if name not in ALLOWED_OVERRIDES:
            raise SpecError(f"{name} is not an experiment parameter "
                            f"(allowed: {sorted(ALLOWED_OVERRIDES)})")
        typ, allowed = ALLOWED_OVERRIDES[name]
        if typ in (float, int):
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise SpecError(f"{name} must be a number")
            if typ is int:
                if float(value) != int(value):
                    raise SpecError(f"{name} must be a whole number")
                value = int(value)
            else:
                value = float(value)
            if not allowed[0] <= value <= allowed[1]:
                raise SpecError(f"{name}={value} outside {allowed}")
        elif value not in allowed or not isinstance(value, typ):
            raise SpecError(f"{name} must be one of {allowed}")
        out[name] = value
    return {"overrides": dict(sorted(out.items()))}


def spec_hash(spec: dict) -> str:
    """Identity of a hypothesis under the current protocol (baseline-independent)."""
    payload = {"protocol": PROTOCOL, "overrides": spec["overrides"]}
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def spec_for_title(title: str) -> dict | None:
    spec = SPEC_BY_TITLE.get(title)
    return normalize_spec(spec) if spec else None


def describe(spec: dict) -> str:
    return ", ".join(f"{k}={v}" for k, v in sorted(spec["overrides"].items()))


# ── Candidates and queue ─────────────────────────────────


def active_baseline(db: Session) -> StrategyConfig | None:
    """The active owner version, if it is a PULLBACK-engine strategy (experiments tune that
    engine's parameters; an active SMA_TREND version has no experiment baseline)."""
    return (db.query(StrategyConfig).filter_by(is_active=True, role=ROLE_OWNER,
                                               strategy_type="PULLBACK")
            .order_by(StrategyConfig.version.desc()).first())


def already_tested(db: Session, spec: dict, baseline_version: int | None = None) -> StrategyExperiment | None:
    """A non-failed experiment of the same spec under this protocol, against ANY baseline
    (`baseline_version` is ignored; kept for callers)."""
    return (db.query(StrategyExperiment)
            .filter(StrategyExperiment.spec_hash == spec_hash(spec),
                    StrategyExperiment.status != "FAILED").first())


def create_candidate(db: Session, baseline: StrategyConfig, spec: dict) -> StrategyConfig:
    values = {c: getattr(baseline, c) for c in COPIED} | spec["overrides"]
    if not values["reject_below"] <= values["watchlist_below"] <= values["strong_above"]:
        raise SpecError("thresholds must satisfy reject_below <= watchlist_below <= strong_above")
    version = (db.query(func.max(StrategyConfig.version)).scalar() or 0) + 1
    cand = StrategyConfig(
        version=version, role=ROLE_CANDIDATE, is_active=False, parent_version=baseline.version,
        name=f"Candidate of v{baseline.version}: {describe(spec)}"[:100],
        description=f"Experiment candidate (backtests only). Overrides: {describe(spec)}",
        **values,
    )
    db.add(cand)
    db.flush()
    return cand


def _new_experiment(db: Session, spec: dict, baseline: StrategyConfig, proposal_id=None,
                    hypothesis: str | None = None) -> StrategyExperiment:
    exp = StrategyExperiment(proposal_id=proposal_id, spec=spec, spec_hash=spec_hash(spec),
                             baseline_version=baseline.version, status="QUEUED",
                             reasons=[{"hypothesis": hypothesis}] if hypothesis else None)
    db.add(exp)
    db.flush()            # visible to already_tested() for the next one
    return exp


def queue_from_proposals(db: Session) -> list[StrategyExperiment]:
    """One QUEUED experiment per AUTO_APPROVED proposal with a spec not tested yet."""
    baseline = active_baseline(db)
    if baseline is None:
        return []
    queued = []
    props = (db.query(StrategyProposal).filter(StrategyProposal.status == "AUTO_APPROVED",
                                               StrategyProposal.experiment_spec.isnot(None))
             .order_by(StrategyProposal.id).all())
    for p in props:
        try:
            spec = normalize_spec(p.experiment_spec)
        except SpecError as e:
            p.status, p.review_note = "DISCARDED", f"invalid experiment spec: {e}"
            continue
        prior = already_tested(db, spec)
        if prior is not None:
            p.status = "TESTING" if prior.status in ("QUEUED", "RUNNING") else \
                {"VALIDATED": "VALIDATED", "REJECTED": "DISCARDED"}.get(prior.verdict, "INCONCLUSIVE")
            p.review_note = f"same experiment already run as #{prior.id} (protocol v{PROTOCOL})"
            continue
        queued.append(_new_experiment(db, spec, baseline, proposal_id=p.id))
        p.status = "TESTING"
    db.commit()
    return queued


def queue_preregistered(db: Session) -> list[StrategyExperiment]:
    baseline = active_baseline(db)
    if baseline is None:
        return []
    queued = []
    for h in PREREGISTERED:
        spec = normalize_spec(h["spec"])
        if already_tested(db, spec) is None:
            queued.append(_new_experiment(db, spec, baseline, hypothesis=h["id"]))
    db.commit()
    return queued


# ── Evaluation ───────────────────────────────────────────


def data_periods(db: Session) -> tuple[datetime, datetime, datetime]:
    """(dev_start, HOLDOUT_START, data_end) from the 1h candles every symbol has."""
    firsts, lasts = [], []
    for sym in SYMBOLS:
        lo, hi = db.query(func.min(OHLCVCandle.open_time), func.max(OHLCVCandle.open_time)).filter(
            OHLCVCandle.symbol == sym, OHLCVCandle.timeframe == "1h",
            OHLCVCandle.is_closed.is_(True)).one()
        if lo is None:
            raise RuntimeError(f"no 1h candles for {sym}")
        firsts.append(_utc(lo))
        lasts.append(_utc(hi))
    day = lambda d: d.replace(hour=0, minute=0, second=0, microsecond=0)  # noqa: E731
    data_end = day(min(lasts))
    dev_start = day(max(firsts)) + timedelta(days=WARMUP_DAYS)
    # the 1D EMA200 needs 200 daily bars: no decision is possible before it is complete
    for sym in SYMBOLS:
        first_ready = db.query(func.min(Indicator.open_time)).filter(
            Indicator.symbol == sym, Indicator.timeframe == "1d",
            Indicator.ema_200.isnot(None)).scalar()
        if first_ready is not None:
            dev_start = max(dev_start, day(_utc(first_ready)) + timedelta(days=2))
    if HOLDOUT_START - dev_start < timedelta(days=MIN_DEV_DAYS):
        raise RuntimeError(f"development period shorter than {MIN_DEV_DAYS} days "
                           f"({dev_start.date()} -> {HOLDOUT_START.date()}); backfill history")
    if data_end <= HOLDOUT_START:
        raise RuntimeError("no data after the holdout start")
    return dev_start, HOLDOUT_START, data_end


def cost_fingerprint(db: Session) -> str:
    """Changes whenever fee schedules or cost assumption sets change."""
    rows = []
    for model in (FeeSchedule, CostAssumptionSet):
        for r in db.query(model).order_by(model.id).all():
            rows.append({c.name: str(getattr(r, c.name)) for c in model.__table__.columns})
    return hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]


def _pool(per_symbol: dict[str, dict[str, tuple[list, list]]]) -> dict:
    """per_symbol[sym][scenario] = (trade nets, trade R) -> pooled metrics per scenario."""
    out = {}
    scenarios = {sc for d in per_symbol.values() for sc in d}
    for sc in sorted(scenarios):
        nets = [x for d in per_symbol.values() for x in d.get(sc, ([], []))[0]]
        rs = [x for d in per_symbol.values() for x in d.get(sc, ([], []))[1]]
        gp, gl = sum(x for x in nets if x > 0), -sum(x for x in nets if x <= 0)
        out[sc] = {
            "trades": len(nets), "net_pnl": round(sum(nets), 4),
            "net_r": round(sum(rs), 4),
            "profit_factor": round(gp / gl, 4) if gl > 0 else None,
            "win_rate_pct": round(sum(1 for x in nets if x > 0) / len(nets) * 100, 2) if nets else None,
            "expectancy_r": round(sum(rs) / len(rs), 4) if rs else None,
            "by_symbol": {s: {"trades": len(d.get(sc, ([], []))[0]),
                              "net_pnl": round(sum(d.get(sc, ([], []))[0]), 4),
                              "net_r": round(sum(d.get(sc, ([], []))[1]), 4)}
                          for s, d in per_symbol.items()},
        }
    return out


def _trades_of(run: BacktestRun) -> dict[str, tuple[list, list]]:
    sc = (run.cost_report or {}).get("scenarios", {})
    return {k: (list(v.get("trade_net_pnl", [])), list(v.get("trade_r", []))) for k, v in sc.items()}


def _entries_of(run: BacktestRun, scenario: str) -> list[list]:
    sc = (run.cost_report or {}).get("scenarios", {}).get(scenario, {})
    return [[t, r] for t, r in zip(sc.get("trade_entry_time", []), sc.get("trade_r", []))]


def evaluate_period(version: int, start: datetime, end: datetime, split: str) -> dict:
    """One backtest per symbol over [start, end); pooled metrics + trade entries (R)."""
    from app.quality_gate.backtester import run_backtest

    per_symbol, runs, entries = {}, {}, {SCENARIO: [], "NO_COSTS": []}
    for sym in SYMBOLS:
        res = run_backtest(sym, version, start, end, data_split=split)
        if "error" in res:
            raise RuntimeError(f"{split.lower()} {sym} v{version}: {res['error']}")
        runs[sym] = res["backtest_id"]
        db = SessionLocal()
        try:
            run = db.get(BacktestRun, res["backtest_id"])
            per_symbol[sym] = _trades_of(run)
            for sc in entries:
                entries[sc].extend(_entries_of(run, sc))
        finally:
            db.close()
    return {"scenarios": _pool(per_symbol), "backtest_ids": runs, "entries": entries}


def _as_pairs(entries: list[list]) -> list[tuple[datetime, float]]:
    return [(_utc(datetime.fromisoformat(t)), float(r)) for t, r in entries]


def _criterion(name, value, required, ok) -> dict:
    return {"criterion": name, "value": value, "required": required, "pass": bool(ok)}


def dev_verdict(cand: dict, base: dict, start: datetime, end: datetime,
                alpha: float) -> tuple[str | None, list[dict], dict]:
    """None = passed development (go to holdout); else INCONCLUSIVE / REJECTED."""
    c = cand["scenarios"][SCENARIO]
    ce, be = _as_pairs(cand["entries"][SCENARIO]), _as_pairs(base["entries"][SCENARIO])
    test = stats.paired_weekly(ce, be, start, end, alpha, BLOCK_WEEKS, N_BOOT)
    periods = stats.period_sums(ce)
    share = (sum(1 for v in periods.values() if v > 0) / len(periods)) if periods else 0.0
    positive = sum(1 for r in c["by_symbol"].values() if r["net_r"] > 0)
    checks = [
        _criterion("development trades (CONSERVATIVE, all symbols)", c["trades"],
                   f">= {MIN_DEV_TRADES}", c["trades"] >= MIN_DEV_TRADES),
        _criterion("candidate net R after CONSERVATIVE costs", c["net_r"], "> 0", c["net_r"] > 0),
        _criterion("paired weekly R vs baseline, lower bound", test["diff_lower_bound"],
                   f"> 0 (alpha {alpha:.4f})", test["diff_lower_bound"] > 0),
        _criterion("share of quarters with positive net R", round(share, 3),
                   f">= {MIN_POSITIVE_PERIOD_SHARE}", share >= MIN_POSITIVE_PERIOD_SHARE),
        _criterion("symbols with positive net R", positive, f">= {MIN_POSITIVE_SYMBOLS}",
                   positive >= MIN_POSITIVE_SYMBOLS),
    ]
    detail = {"paired_test": test, "quarters": {k: round(v, 3) for k, v in periods.items()}}
    if all(x["pass"] for x in checks):
        return None, checks, detail
    if not checks[0]["pass"] and checks[1]["pass"]:
        return "INCONCLUSIVE", checks, detail     # promising but too few trades
    return "REJECTED", checks, detail


def holdout_verdict(cand: dict, base: dict, start: datetime, end: datetime,
                    alpha: float) -> tuple[str, list[dict], dict]:
    c = cand["scenarios"][SCENARIO]
    ce, be = _as_pairs(cand["entries"][SCENARIO]), _as_pairs(base["entries"][SCENARIO])
    test = stats.paired_weekly(ce, be, start, end, alpha, BLOCK_WEEKS, N_BOOT)
    checks = [
        _criterion("holdout trades", c["trades"], f">= {HOLDOUT_MIN_TRADES}",
                   c["trades"] >= HOLDOUT_MIN_TRADES),
        _criterion("holdout net R after CONSERVATIVE costs", c["net_r"], "> 0", c["net_r"] > 0),
        _criterion("holdout paired weekly R vs baseline, lower bound", test["diff_lower_bound"],
                   f"> 0 (alpha {alpha:.4f})", test["diff_lower_bound"] > 0),
    ]
    detail = {"paired_test": test}
    if all(x["pass"] for x in checks):
        return "VALIDATED", checks, detail
    if not checks[0]["pass"] and checks[1]["pass"]:
        return "INCONCLUSIVE", checks, detail
    return "REJECTED", checks, detail


def _cached_baseline(db: Session, exp: StrategyExperiment, part: str, fingerprint: str) -> dict | None:
    """Baseline results of an earlier experiment on the same version, periods and costs."""
    priors = (db.query(StrategyExperiment)
              .filter(StrategyExperiment.status == "COMPLETED",
                      StrategyExperiment.baseline_version == exp.baseline_version,
                      StrategyExperiment.dev_start == exp.dev_start,
                      StrategyExperiment.holdout_start == exp.holdout_start,
                      StrategyExperiment.id != exp.id)
              .order_by(StrategyExperiment.id.desc()).all())
    for prior in priors:
        res = prior.dev_results if part == "dev" else prior.holdout_results
        res = res or {}
        if res.get("protocol") != PROTOCOL or res.get("cost_fingerprint") != fingerprint:
            continue
        if part == "holdout" and _utc(prior.data_end) != _utc(exp.data_end):
            continue
        if res.get("baseline"):
            return res["baseline"]
    return None


def experiments_tried(db: Session, upto_id: int) -> int:
    """Experiments evaluated under this protocol up to and including `upto_id`."""
    return sum(1 for e in db.query(StrategyExperiment).filter(
        StrategyExperiment.status.in_(("RUNNING", "COMPLETED")),
        StrategyExperiment.id <= upto_id)
        if (e.dev_results or {}).get("protocol", PROTOCOL if e.status == "RUNNING" else None) == PROTOCOL)


def holdout_looks(db: Session) -> int:
    """Holdout looks already taken under this protocol (the holdout ledger)."""
    return sum(1 for e in db.query(StrategyExperiment).filter(
        StrategyExperiment.holdout_results.isnot(None))
        if (e.holdout_results or {}).get("protocol") == PROTOCOL)


# ── Running ──────────────────────────────────────────────

PROPOSAL_STATUS = {"VALIDATED": "VALIDATED", "REJECTED": "DISCARDED", "INCONCLUSIVE": "INCONCLUSIVE"}


def run_experiment(experiment_id: int, now: datetime | None = None) -> dict:
    db = SessionLocal()
    try:
        exp = db.get(StrategyExperiment, experiment_id)
        if exp is None or exp.status != "QUEUED":
            return {"error": "experiment not queued", "experiment_id": experiment_id}
        baseline = db.query(StrategyConfig).filter_by(version=exp.baseline_version).one()
        exp.status, exp.started_at = "RUNNING", datetime.now(timezone.utc)
        exp.dev_start, exp.holdout_start, exp.data_end = data_periods(db)
        cand = create_candidate(db, baseline, exp.spec)
        exp.candidate_version = cand.version
        db.commit()
        tried = experiments_tried(db, exp.id)
        exp.experiments_tried = tried
        fp = cost_fingerprint(db)
        hypothesis = next((r.get("hypothesis") for r in (exp.reasons or []) if "hypothesis" in r), None)
        db.commit()
        logger.info("Experiment started", experiment_id=exp.id, spec=exp.spec,
                    candidate_version=cand.version, baseline_version=baseline.version)

        alpha_dev = ALPHA / max(1, tried)
        base = _cached_baseline(db, exp, "dev", fp) or evaluate_period(
            baseline.version, exp.dev_start, exp.holdout_start, "DEV")
        cand_res = evaluate_period(cand.version, exp.dev_start, exp.holdout_start, "DEV")
        verdict, reasons, detail = dev_verdict(cand_res, base, exp.dev_start, exp.holdout_start, alpha_dev)
        exp.dev_results = {"protocol": PROTOCOL, "cost_fingerprint": fp, "scenario": SCENARIO,
                           "baseline": base, "candidate": cand_res, "alpha": alpha_dev,
                           "experiments_tried": tried, **detail}
        if verdict is None:   # passed development: one counted look at the holdout
            look = holdout_looks(db) + 1
            alpha_h = ALPHA / look
            hbase = _cached_baseline(db, exp, "holdout", fp) or evaluate_period(
                baseline.version, exp.holdout_start, exp.data_end, "HOLDOUT")
            hcand = evaluate_period(cand.version, exp.holdout_start, exp.data_end, "HOLDOUT")
            verdict, hold_reasons, hdetail = holdout_verdict(hcand, hbase, exp.holdout_start,
                                                             exp.data_end, alpha_h)
            exp.holdout_results = {"protocol": PROTOCOL, "cost_fingerprint": fp, "look": look,
                                   "alpha": alpha_h, "baseline": hbase, "candidate": hcand,
                                   "scenarios": hcand["scenarios"], **hdetail}
            reasons = reasons + hold_reasons
        if hypothesis:
            reasons = [{"hypothesis": hypothesis}] + reasons
        exp.verdict, exp.reasons = verdict, reasons
        exp.status, exp.completed_at = "COMPLETED", datetime.now(timezone.utc)

        prop = db.get(StrategyProposal, exp.proposal_id) if exp.proposal_id else None
        if prop is not None:
            prop.status = PROPOSAL_STATUS[verdict]
            prop.review_note = f"Experiment #{exp.id}: {verdict}"
        if verdict == "VALIDATED":
            exp.rewrite_proposal_id = _propose_rewrite(db, exp, baseline).id
        db.add(SystemEvent(event_type=f"experiment_{verdict.lower()}", source="experiments",
                           message=f"Experiment #{exp.id} ({describe(exp.spec)}) vs "
                                   f"v{baseline.version}: {verdict}"))
        db.commit()
        logger.info("Experiment completed", experiment_id=exp.id, verdict=verdict)
        return {"experiment_id": exp.id, "verdict": verdict, "reasons": reasons}
    except Exception as e:
        db.rollback()
        logger.error("Experiment failed", experiment_id=experiment_id, error=str(e))
        exp = db.get(StrategyExperiment, experiment_id)
        if exp is not None:
            exp.status, exp.error_message = "FAILED", str(e)[:500]
            exp.completed_at = datetime.now(timezone.utc)
            prop = db.get(StrategyProposal, exp.proposal_id) if exp.proposal_id else None
            if prop is not None and prop.status == "TESTING":
                prop.status = "AUTO_APPROVED"      # retried on the next run
            db.commit()
        return {"error": str(e), "experiment_id": experiment_id}
    finally:
        db.close()


def _propose_rewrite(db: Session, exp: StrategyExperiment, baseline: StrategyConfig) -> StrategyProposal:
    """The only output of a validated experiment: a proposal the OWNER must decide on."""
    c = exp.dev_results["candidate"]["scenarios"][SCENARIO]
    h = exp.holdout_results["candidate"]["scenarios"][SCENARIO]
    p = StrategyProposal(
        run_id=0, title=f"Validated experiment #{exp.id}: rewrite strategy with {describe(exp.spec)}"[:200],
        description=(f"Candidate v{exp.candidate_version} (v{baseline.version} + {describe(exp.spec)}) "
                     "beat the baseline on paired weekly tests in development and on the untouched "
                     "holdout after CONSERVATIVE costs (multiple-testing corrected). "
                     "Review it and decide whether to adopt it as a new strategy version."),
        rationale=(f"Development: {c['trades']} trades, net {c['net_r']}R, "
                   f"expectancy {c['expectancy_r']}R, weekly diff lower bound "
                   f"{exp.dev_results['paired_test']['diff_lower_bound']}R. Holdout: "
                   f"{h['trades']} trades, net {h['net_r']}R, weekly diff lower bound "
                   f"{exp.holdout_results['paired_test']['diff_lower_bound']}R."),
        change_type="STRATEGY_REWRITE", proposed_change=describe(exp.spec),
        experiment_spec=exp.spec, sample_size=c["trades"] + h["trades"],
        evidence={"experiment_id": exp.id, "reasons": exp.reasons,
                  "dev": {k: v for k, v in exp.dev_results.items() if k not in ("baseline", "candidate")},
                  "holdout": {k: v for k, v in exp.holdout_results.items()
                              if k not in ("baseline", "candidate")}},
        symbols="ALL", period_start=exp.dev_start, period_end=exp.data_end,
        confidence="MEDIUM",
        limitations=(f"{exp.experiments_tried} experiment(s) tried so far: the more variants are "
                     "tried, the more likely one passes by chance. Backtests use spot candles "
                     "and assumed historical spreads. Past regimes may not repeat."),
        validation_experiment=("Owner decision. If adopted: a new owner version, then >= 30 days "
                               "of forward paper trading before any further step."),
        status="PENDING",
    )
    db.add(p)
    db.flush()
    db.add(SystemEvent(event_type="strategy_rewrite_proposed", source="experiments",
                       message=f"Experiment #{exp.id} validated; owner review requested "
                               f"(proposal #{p.id})"))
    return p


def run_pending_experiments(max_experiments: int = MAX_EXPERIMENTS_PER_RUN) -> dict:
    """Queue experiments for auto-approved proposals, then run up to `max_experiments`."""
    db = SessionLocal()
    try:
        cutoff = datetime.now(timezone.utc) - STALE_RUNNING
        for stale in db.query(StrategyExperiment).filter(StrategyExperiment.status == "RUNNING",
                                                         StrategyExperiment.started_at < cutoff):
            stale.status, stale.error_message = "FAILED", "interrupted (process restarted)"
        db.commit()
        queue_from_proposals(db)
        queue_preregistered(db)
        ids = [e.id for e in db.query(StrategyExperiment).filter_by(status="QUEUED")
               .order_by(StrategyExperiment.id).limit(max_experiments)]
    finally:
        db.close()
    results = [run_experiment(i) for i in ids]
    return {"ran": len(results), "results": results}


def experiment_dict(e: StrategyExperiment) -> dict:
    return {
        "id": e.id, "proposal_id": e.proposal_id, "spec": e.spec, "description": describe(e.spec),
        "baseline_version": e.baseline_version, "candidate_version": e.candidate_version,
        "status": e.status, "verdict": e.verdict, "reasons": e.reasons,
        "dev_start": e.dev_start.isoformat() if e.dev_start else None,
        "holdout_start": e.holdout_start.isoformat() if e.holdout_start else None,
        "data_end": e.data_end.isoformat() if e.data_end else None,
        "dev_results": e.dev_results, "holdout_results": e.holdout_results,
        "experiments_tried": e.experiments_tried, "rewrite_proposal_id": e.rewrite_proposal_id,
        "error_message": e.error_message,
        "created_at": e.created_at.isoformat() if e.created_at else None,
        "completed_at": e.completed_at.isoformat() if e.completed_at else None,
    }
