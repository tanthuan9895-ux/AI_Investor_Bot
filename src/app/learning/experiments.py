"""Automatic strategy experiments (backtests only — never changes the active strategy).

Owner decision (2026-12-21): proposals that carry a machine-runnable experiment spec are
approved automatically *for experimentation*, because the system is still learning. Only
when an experiment is VALIDATED does the system ask the owner — with a STRATEGY_REWRITE
proposal — whether to adopt it as a new strategy. Adoption is always manual: candidate
versions are created with the candidate role, and the database refuses an active candidate.

Protocol for one experiment (candidate = the active owner version + whitelisted overrides):
1. Development period [dev_start, holdout_start): rolling walk-forward (3 months train /
   1 month test; nothing is fitted, so the evidence is the pooled out-of-sample months) on
   every symbol, for the candidate and for the baseline, under every cost scenario.
2. Development criteria (CONSERVATIVE costs, OOS pooled over all symbols):
   trades >= MIN_OOS_TRADES, net > 0, profit factor >= MIN_PROFIT_FACTOR, expectancy (R)
   above the baseline's, and net > 0 on at least MIN_POSITIVE_SYMBOLS symbols.
   Too few trades -> INCONCLUSIVE; any other failure -> REJECTED.
3. Only a candidate that passes is run once on the holdout [holdout_start, data_end) (the
   most recent HOLDOUT_DAYS): CONSERVATIVE net > 0 and expectancy > 0 with at least
   HOLDOUT_MIN_TRADES trades -> VALIDATED; fewer trades -> INCONCLUSIVE; else REJECTED.

Guards against finding luck instead of a rule: a fixed parameter whitelist with bounds,
at most MAX_EXPERIMENTS_PER_RUN per run, the holdout is only touched by candidates that
passed development, the same spec is never re-tested against the same baseline, and the
running count of experiments tried is stored with every verdict and shown to the owner.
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
    OHLCVCandle,
    ROLE_CANDIDATE,
    ROLE_OWNER,
    StrategyConfig,
    StrategyExperiment,
    StrategyProposal,
    SystemEvent,
)

logger = structlog.get_logger()

AUTO_REVIEWER = "auto:experiment-policy"
AUTO_NOTE = "Backtest experiment only; adopting a strategy needs the owner."

HOLDOUT_DAYS = 60
WARMUP_DAYS = 42          # 4h EMA200 needs ~34 days of 4h bars before the first decision
TRAIN_MONTHS, TEST_MONTHS = 3, 1
SCENARIO = "CONSERVATIVE"
MIN_OOS_TRADES = 100
MIN_PROFIT_FACTOR = 1.2   # same bar as the Quality Gate
MIN_POSITIVE_SYMBOLS = 3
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
}

# Runnable specs for the proposals the learning engine can generate.
SPEC_BY_TITLE = {
    "Experiment: reduce cost per unit of risk":
        {"overrides": {"stop_atr_multiplier": 2.5, "stop_atr_timeframe": "4h"}},
    "Raise minimum signal score threshold": {"overrides": {"watchlist_below": 65.0}},
    "Test minimum volume ratio filter": {"overrides": {"min_volume_ratio": 1.0}},
    "Experiment: minimum volume filter": {"overrides": {"min_volume_ratio": 1.0}},
}

COPIED = ("paper_equity", "risk_per_trade_pct", "max_concurrent_positions",
          "min_reward_risk_ratio", "allow_short", "maker_fee_pct", "taker_fee_pct",
          "slippage_pct", "reject_below", "watchlist_below", "strong_above", "weight_trend",
          "weight_pullback", "weight_momentum", "weight_volume", "weight_rr",
          "stop_atr_multiplier", "stop_atr_timeframe", "min_volume_ratio", "max_position_pct")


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
        if typ is float:
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise SpecError(f"{name} must be a number")
            value = float(value)
            if not allowed[0] <= value <= allowed[1]:
                raise SpecError(f"{name}={value} outside {allowed}")
        elif value not in allowed or not isinstance(value, typ):
            raise SpecError(f"{name} must be one of {allowed}")
        out[name] = value
    return {"overrides": dict(sorted(out.items()))}


def spec_hash(spec: dict) -> str:
    return hashlib.sha256(json.dumps(spec, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def spec_for_title(title: str) -> dict | None:
    spec = SPEC_BY_TITLE.get(title)
    return normalize_spec(spec) if spec else None


def describe(spec: dict) -> str:
    return ", ".join(f"{k}={v}" for k, v in sorted(spec["overrides"].items()))


# ── Candidates and queue ─────────────────────────────────


def active_baseline(db: Session) -> StrategyConfig | None:
    return (db.query(StrategyConfig).filter_by(is_active=True, role=ROLE_OWNER)
            .order_by(StrategyConfig.version.desc()).first())


def already_tested(db: Session, spec: dict, baseline_version: int) -> StrategyExperiment | None:
    """A non-failed experiment of the same spec against the same baseline."""
    return (db.query(StrategyExperiment)
            .filter(StrategyExperiment.spec_hash == spec_hash(spec),
                    StrategyExperiment.baseline_version == baseline_version,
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
        prior = already_tested(db, spec, baseline.version)
        if prior is not None:
            p.status = "TESTING" if prior.status in ("QUEUED", "RUNNING") else \
                {"VALIDATED": "VALIDATED", "REJECTED": "DISCARDED"}.get(prior.verdict, "INCONCLUSIVE")
            p.review_note = f"same experiment already run as #{prior.id} against v{baseline.version}"
            continue
        exp = StrategyExperiment(proposal_id=p.id, spec=spec, spec_hash=spec_hash(spec),
                                 baseline_version=baseline.version, status="QUEUED")
        db.add(exp)
        db.flush()            # visible to already_tested() for the next proposal
        p.status = "TESTING"
        queued.append(exp)
    db.commit()
    return queued


# ── Evaluation ───────────────────────────────────────────


def data_periods(db: Session) -> tuple[datetime, datetime, datetime]:
    """(dev_start, holdout_start, data_end) from the 1h candles every symbol has."""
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
    holdout_start = data_end - timedelta(days=HOLDOUT_DAYS)
    if holdout_start - dev_start < timedelta(days=30 * (TRAIN_MONTHS + TEST_MONTHS)):
        raise RuntimeError("not enough history for one walk-forward window before the holdout")
    return dev_start, holdout_start, data_end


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
            "profit_factor": round(gp / gl, 4) if gl > 0 else None,
            "win_rate_pct": round(sum(1 for x in nets if x > 0) / len(nets) * 100, 2) if nets else None,
            "expectancy_r": round(sum(rs) / len(rs), 4) if rs else None,
            "by_symbol": {s: {"trades": len(d.get(sc, ([], []))[0]),
                              "net_pnl": round(sum(d.get(sc, ([], []))[0]), 4)}
                          for s, d in per_symbol.items()},
        }
    return out


def _trades_of(run: BacktestRun) -> dict[str, tuple[list, list]]:
    sc = (run.cost_report or {}).get("scenarios", {})
    return {k: (list(v.get("trade_net_pnl", [])), list(v.get("trade_r", []))) for k, v in sc.items()}


def evaluate_walk_forward(version: int, start: datetime, end: datetime) -> dict:
    """Pooled OOS months of a rolling walk-forward on every symbol."""
    from app.quality_gate.backtester import run_walk_forward

    per_symbol, runs = {}, {}
    for sym in SYMBOLS:
        res = run_walk_forward(sym, version, start, end, TRAIN_MONTHS, TEST_MONTHS)
        if "error" in res:
            raise RuntimeError(f"walk-forward {sym} v{version}: {res['error']}")
        runs[sym] = res["backtest_id"]
        db = SessionLocal()
        try:
            merged: dict[str, tuple[list, list]] = {}
            for w in res["oos"]["window_ids"]:
                for k, (n, r) in _trades_of(db.get(BacktestRun, w["test_backtest_id"])).items():
                    merged.setdefault(k, ([], []))
                    merged[k][0].extend(n)
                    merged[k][1].extend(r)
            per_symbol[sym] = merged
        finally:
            db.close()
    return {"scenarios": _pool(per_symbol), "walk_forward_ids": runs,
            "windows": len(res["oos"]["window_ids"])}


def evaluate_holdout(version: int, start: datetime, end: datetime) -> dict:
    from app.quality_gate.backtester import run_backtest

    per_symbol, runs = {}, {}
    for sym in SYMBOLS:
        res = run_backtest(sym, version, start, end, data_split="HOLDOUT")
        if "error" in res:
            raise RuntimeError(f"holdout {sym} v{version}: {res['error']}")
        runs[sym] = res["backtest_id"]
        db = SessionLocal()
        try:
            per_symbol[sym] = _trades_of(db.get(BacktestRun, res["backtest_id"]))
        finally:
            db.close()
    return {"scenarios": _pool(per_symbol), "backtest_ids": runs}


def _criterion(name, value, required, ok) -> dict:
    return {"criterion": name, "value": value, "required": required, "pass": bool(ok)}


def dev_verdict(cand: dict, base: dict) -> tuple[str | None, list[dict]]:
    """None = passed development (go to holdout); else INCONCLUSIVE / REJECTED."""
    c, b = cand["scenarios"][SCENARIO], base["scenarios"][SCENARIO]
    positive = sum(1 for r in c["by_symbol"].values() if r["net_pnl"] > 0)
    checks = [
        _criterion("OOS trades (CONSERVATIVE, all symbols)", c["trades"], f">= {MIN_OOS_TRADES}",
                   c["trades"] >= MIN_OOS_TRADES),
        _criterion("OOS net PnL after CONSERVATIVE costs", c["net_pnl"], "> 0", c["net_pnl"] > 0),
        _criterion("OOS profit factor", c["profit_factor"], f">= {MIN_PROFIT_FACTOR}",
                   c["profit_factor"] is not None and c["profit_factor"] >= MIN_PROFIT_FACTOR),
        _criterion("OOS expectancy (R) vs baseline", c["expectancy_r"],
                   f"> baseline {b['expectancy_r']}",
                   c["expectancy_r"] is not None and
                   (b["expectancy_r"] is None or c["expectancy_r"] > b["expectancy_r"])),
        _criterion("symbols with positive OOS net", positive, f">= {MIN_POSITIVE_SYMBOLS}",
                   positive >= MIN_POSITIVE_SYMBOLS),
    ]
    if all(x["pass"] for x in checks):
        return None, checks
    if not checks[0]["pass"]:
        return "INCONCLUSIVE", checks
    return "REJECTED", checks


def holdout_verdict(hold: dict) -> tuple[str, list[dict]]:
    c = hold["scenarios"][SCENARIO]
    checks = [
        _criterion("holdout trades", c["trades"], f">= {HOLDOUT_MIN_TRADES}",
                   c["trades"] >= HOLDOUT_MIN_TRADES),
        _criterion("holdout net PnL after CONSERVATIVE costs", c["net_pnl"], "> 0", c["net_pnl"] > 0),
        _criterion("holdout expectancy (R)", c["expectancy_r"], "> 0",
                   c["expectancy_r"] is not None and c["expectancy_r"] > 0),
    ]
    if all(x["pass"] for x in checks):
        return "VALIDATED", checks
    return ("INCONCLUSIVE" if not checks[0]["pass"] else "REJECTED"), checks


def _cached_baseline(db: Session, exp: StrategyExperiment) -> dict | None:
    prior = (db.query(StrategyExperiment)
             .filter(StrategyExperiment.status == "COMPLETED",
                     StrategyExperiment.baseline_version == exp.baseline_version,
                     StrategyExperiment.dev_start == exp.dev_start,
                     StrategyExperiment.holdout_start == exp.holdout_start,
                     StrategyExperiment.id != exp.id)
             .order_by(StrategyExperiment.id.desc()).first())
    return (prior.dev_results or {}).get("baseline") if prior else None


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
        exp.experiments_tried = db.query(StrategyExperiment).filter(
            StrategyExperiment.status.in_(("RUNNING", "COMPLETED")),
            StrategyExperiment.id <= exp.id).count()
        db.commit()
        logger.info("Experiment started", experiment_id=exp.id, spec=exp.spec,
                    candidate_version=cand.version, baseline_version=baseline.version)

        base = _cached_baseline(db, exp) or evaluate_walk_forward(
            baseline.version, exp.dev_start, exp.holdout_start)
        cand_res = evaluate_walk_forward(cand.version, exp.dev_start, exp.holdout_start)
        exp.dev_results = {"baseline": base, "candidate": cand_res, "scenario": SCENARIO}
        verdict, reasons = dev_verdict(cand_res, base)
        if verdict is None:   # passed development: the one and only look at the holdout
            exp.holdout_results = evaluate_holdout(cand.version, exp.holdout_start, exp.data_end)
            verdict, hold_reasons = holdout_verdict(exp.holdout_results)
            reasons = reasons + hold_reasons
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
    h = exp.holdout_results["scenarios"][SCENARIO]
    p = StrategyProposal(
        run_id=0, title=f"Validated experiment #{exp.id}: rewrite strategy with {describe(exp.spec)}"[:200],
        description=(f"Candidate v{exp.candidate_version} (v{baseline.version} + {describe(exp.spec)}) "
                     "passed walk-forward out-of-sample and holdout tests after CONSERVATIVE costs. "
                     "Review it and decide whether to adopt it as a new strategy version."),
        rationale=(f"OOS: {c['trades']} trades, net {c['net_pnl']}, PF {c['profit_factor']}, "
                   f"expectancy {c['expectancy_r']}R. Holdout: {h['trades']} trades, "
                   f"net {h['net_pnl']}, expectancy {h['expectancy_r']}R."),
        change_type="STRATEGY_REWRITE", proposed_change=describe(exp.spec),
        experiment_spec=exp.spec, sample_size=c["trades"] + h["trades"],
        evidence={"experiment_id": exp.id, "dev": exp.dev_results, "holdout": exp.holdout_results,
                  "reasons": exp.reasons},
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
