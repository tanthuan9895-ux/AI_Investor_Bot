"""
System validation checks — verifies software correctness, data integrity,
risk controls, idempotency, restart/recovery, and auditability.

Track 1 of the Quality Gate. Can PASS independently of Trading Performance.
"""

from datetime import datetime, timedelta, timezone

import structlog
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import (
    DataFreshness,
    OHLCVCandle,
    PaperTrade,
    Signal,
    StrategyConfig,
    SystemEvent,
    SystemValidationCheck,
)

logger = structlog.get_logger()


def run_system_validation(gate_id: int) -> list[dict]:
    """Run all system validation checks. Returns list of results."""
    db = SessionLocal()
    try:
        checks = []

        # Data Integrity checks
        checks.append(_check_no_duplicate_candles(db, gate_id))
        checks.append(_check_no_data_gaps(db, gate_id))
        checks.append(_check_candle_quality(db, gate_id))

        # Risk Controls
        checks.append(_check_max_positions_enforced(db, gate_id))
        checks.append(_check_no_real_orders(db, gate_id))
        checks.append(_check_risk_per_trade(db, gate_id))

        # Idempotency
        checks.append(_check_no_duplicate_signals(db, gate_id))
        checks.append(_check_no_duplicate_trades(db, gate_id))

        # Auditability
        checks.append(_check_strategy_versioning(db, gate_id))
        checks.append(_check_approval_audit_trail(db, gate_id))
        checks.append(_check_system_events_logged(db, gate_id))

        # Software
        checks.append(_check_stale_data_blocks_signals(db, gate_id))

        db.commit()
        return checks

    finally:
        db.close()


def _save_check(db: Session, gate_id: int, category: str, name: str,
                status: str, details: str) -> dict:
    check = SystemValidationCheck(
        gate_id=gate_id, category=category,
        check_name=name, status=status, details=details,
    )
    db.add(check)
    return {"check": name, "category": category, "status": status, "details": details}


# ── Data Integrity ───────────────────────────────────────


def _check_no_duplicate_candles(db: Session, gate_id: int) -> dict:
    """Verify no duplicate candles exist (unique constraint enforced)."""
    dupes = db.execute(text(
        "SELECT symbol, timeframe, open_time, COUNT(*) as cnt "
        "FROM ohlcv_candles GROUP BY symbol, timeframe, open_time "
        "HAVING COUNT(*) > 1 LIMIT 5"
    )).fetchall()

    if dupes:
        return _save_check(db, gate_id, "DATA_INTEGRITY",
                          "No duplicate candles", "FAIL",
                          f"Found {len(dupes)} duplicate candle groups")
    return _save_check(db, gate_id, "DATA_INTEGRITY",
                      "No duplicate candles", "PASS", "0 duplicates found")


def _check_no_data_gaps(db: Session, gate_id: int) -> dict:
    """Check data freshness records for unresolved gaps."""
    freshness_records = db.query(DataFreshness).all()
    total_gaps = sum(f.gap_count for f in freshness_records)

    if total_gaps > 10:
        return _save_check(db, gate_id, "DATA_INTEGRITY",
                          "Minimal data gaps", "FAIL",
                          f"{total_gaps} total gaps across all pairs")
    return _save_check(db, gate_id, "DATA_INTEGRITY",
                      "Minimal data gaps", "PASS",
                      f"{total_gaps} gaps (acceptable)")


def _check_candle_quality(db: Session, gate_id: int) -> dict:
    """Verify candle OHLC relationships are valid (high >= low, etc.)."""
    bad = db.execute(text(
        "SELECT COUNT(*) FROM ohlcv_candles WHERE high < low OR high < open OR high < close "
        "OR low > open OR low > close"
    )).scalar()

    if bad and bad > 0:
        return _save_check(db, gate_id, "DATA_INTEGRITY",
                          "Candle OHLC validity", "FAIL",
                          f"{bad} candles with invalid OHLC")
    return _save_check(db, gate_id, "DATA_INTEGRITY",
                      "Candle OHLC validity", "PASS", "All candles valid")


# ── Risk Controls ────────────────────────────────────────


def _check_max_positions_enforced(db: Session, gate_id: int) -> dict:
    """Verify that max concurrent positions was never exceeded."""
    config = db.query(StrategyConfig).filter_by(is_active=True).first()
    max_allowed = config.max_concurrent_positions if config else 4

    # True historical maximum of simultaneously open paper trades: at every entry time,
    # count trades that were open at that instant.
    max_ever_open = db.execute(text(
        "SELECT COALESCE(MAX(cnt), 0) FROM ("
        "  SELECT t.entry_time, COUNT(o.id) AS cnt FROM paper_trades t"
        "  JOIN paper_trades o ON o.entry_time <= t.entry_time"
        "   AND (o.exit_time IS NULL OR o.exit_time > t.entry_time)"
        "  GROUP BY t.entry_time"
        ") sub"
    )).scalar() or 0

    if max_ever_open > max_allowed:
        return _save_check(db, gate_id, "RISK_CONTROLS",
                          "Max positions enforced", "FAIL",
                          f"Historical max {max_ever_open} simultaneous open > max {max_allowed}")
    return _save_check(db, gate_id, "RISK_CONTROLS",
                      "Max positions enforced", "PASS",
                      f"Historical max {max_ever_open}/{max_allowed} simultaneous open positions")


FORBIDDEN_EXCHANGE_PATTERNS = (
    "/api/v3/order",
    "/sapi/",
    "X-MBX-APIKEY",
    "withdraw",
    "signature=",
)


def scan_for_order_capability(root=None) -> list[str]:
    """Static scan of the app source for private/trading Binance API usage."""
    import pathlib

    root = pathlib.Path(root or pathlib.Path(__file__).resolve().parents[1])
    me = pathlib.Path(__file__).resolve()
    hits = []
    for path in root.rglob("*.py"):
        if path.resolve() == me:
            continue  # this file lists the patterns themselves
        text_ = path.read_text(encoding="utf-8", errors="ignore")
        for pattern in FORBIDDEN_EXCHANGE_PATTERNS:
            if pattern.lower() in text_.lower():
                hits.append(f"{path.relative_to(root)}: {pattern}")
    return hits


def _check_no_real_orders(db: Session, gate_id: int) -> dict:
    """Confirm no code path can reach private/trading exchange endpoints."""
    hits = scan_for_order_capability()
    if hits:
        return _save_check(db, gate_id, "RISK_CONTROLS",
                          "No real order capability", "FAIL",
                          "Private/trading exchange API usage found: " + "; ".join(hits[:10]))
    return _save_check(db, gate_id, "RISK_CONTROLS",
                      "No real order capability", "PASS",
                      "Static scan: no order/account/withdraw endpoints, API-key headers "
                      "or request signing in app source")


def _check_risk_per_trade(db: Session, gate_id: int) -> dict:
    """Verify no trade exceeded the risk-per-trade limit."""
    config = db.query(StrategyConfig).filter_by(is_active=True).first()
    if not config:
        return _save_check(db, gate_id, "RISK_CONTROLS",
                          "Risk per trade limit", "SKIP", "No active config")

    max_risk = config.paper_equity * (config.risk_per_trade_pct / 100) * 1.1  # 10% tolerance
    over_risk = (
        db.query(Signal)
        .filter(Signal.risk_usdt > max_risk, Signal.approval_status == "APPROVED")
        .count()
    )

    if over_risk > 0:
        return _save_check(db, gate_id, "RISK_CONTROLS",
                          "Risk per trade limit", "FAIL",
                          f"{over_risk} approved signals exceeded risk limit")
    return _save_check(db, gate_id, "RISK_CONTROLS",
                      "Risk per trade limit", "PASS",
                      "All approved signals within risk limit")


# ── Idempotency ──────────────────────────────────────────


def _check_no_duplicate_signals(db: Session, gate_id: int) -> dict:
    """Verify no duplicate signal UIDs."""
    dupes = db.execute(text(
        "SELECT signal_uid, COUNT(*) FROM signals "
        "GROUP BY signal_uid HAVING COUNT(*) > 1 LIMIT 5"
    )).fetchall()

    if dupes:
        return _save_check(db, gate_id, "IDEMPOTENCY",
                          "No duplicate signals", "FAIL",
                          f"{len(dupes)} duplicate signal UIDs")
    return _save_check(db, gate_id, "IDEMPOTENCY",
                      "No duplicate signals", "PASS", "All signal UIDs unique")


def _check_no_duplicate_trades(db: Session, gate_id: int) -> dict:
    """Verify no duplicate trade UIDs."""
    dupes = db.execute(text(
        "SELECT trade_uid, COUNT(*) FROM paper_trades "
        "GROUP BY trade_uid HAVING COUNT(*) > 1 LIMIT 5"
    )).fetchall()

    if dupes:
        return _save_check(db, gate_id, "IDEMPOTENCY",
                          "No duplicate trades", "FAIL",
                          f"{len(dupes)} duplicate trade UIDs")
    return _save_check(db, gate_id, "IDEMPOTENCY",
                      "No duplicate trades", "PASS", "All trade UIDs unique")


# ── Auditability ─────────────────────────────────────────


def _check_strategy_versioning(db: Session, gate_id: int) -> dict:
    """Verify strategy versions are sequential and no gaps."""
    versions = db.query(StrategyConfig.version).order_by(StrategyConfig.version).all()
    version_list = [v[0] for v in versions]

    if not version_list:
        return _save_check(db, gate_id, "AUDITABILITY",
                          "Strategy versioning", "SKIP", "No strategy configs")

    expected = list(range(version_list[0], version_list[-1] + 1))
    gaps = set(expected) - set(version_list)

    if gaps:
        return _save_check(db, gate_id, "AUDITABILITY",
                          "Strategy versioning", "FAIL",
                          f"Missing versions: {sorted(gaps)}")
    return _save_check(db, gate_id, "AUDITABILITY",
                      "Strategy versioning", "PASS",
                      f"Versions {version_list[0]}-{version_list[-1]} sequential")


def _check_approval_audit_trail(db: Session, gate_id: int) -> dict:
    """Verify all executed trades have corresponding approved signals."""
    trades_without_approval = db.execute(text(
        "SELECT COUNT(*) FROM paper_trades pt "
        "LEFT JOIN signals s ON pt.signal_uid = s.signal_uid "
        "WHERE s.approval_status != 'APPROVED' OR s.id IS NULL"
    )).scalar()

    if trades_without_approval and trades_without_approval > 0:
        return _save_check(db, gate_id, "AUDITABILITY",
                          "Approval audit trail", "FAIL",
                          f"{trades_without_approval} trades without approved signals")
    return _save_check(db, gate_id, "AUDITABILITY",
                      "Approval audit trail", "PASS",
                      "All trades have approved signals")


def _check_system_events_logged(db: Session, gate_id: int) -> dict:
    """Verify system events are being logged."""
    recent = db.query(func.count(SystemEvent.id)).filter(
        SystemEvent.created_at >= datetime.now(timezone.utc) - timedelta(days=7)
    ).scalar()

    if recent == 0:
        return _save_check(db, gate_id, "AUDITABILITY",
                          "System events logging", "FAIL",
                          "No system events in last 7 days")
    return _save_check(db, gate_id, "AUDITABILITY",
                      "System events logging", "PASS",
                      f"{recent} events in last 7 days")


def _check_stale_data_blocks_signals(db: Session, gate_id: int) -> dict:
    """Verify from stored data that no signal was generated on stale 1H data.

    A signal is compliant when it was created no later than MAX_STALENESS["1h"]
    after its trigger bar closed (trigger_open_time + 1h).
    """
    from app.collector.validator import MAX_STALENESS

    total = db.query(Signal).count()
    if total == 0:
        return _save_check(db, gate_id, "SOFTWARE",
                          "Stale data blocks signals", "SKIP",
                          "No signals yet — nothing to verify")
    lag_limit_s = int(MAX_STALENESS["1h"].total_seconds())
    violations = db.execute(text(
        "SELECT COUNT(*) FROM signals WHERE trigger_timeframe = '1h' AND "
        "EXTRACT(EPOCH FROM (created_at - (trigger_open_time + interval '1 hour'))) > :lag"
    ), {"lag": lag_limit_s}).scalar()
    early = db.execute(text(
        "SELECT COUNT(*) FROM signals WHERE trigger_timeframe = '1h' AND "
        "created_at < trigger_open_time + interval '1 hour'"
    )).scalar()
    if violations or early:
        return _save_check(db, gate_id, "SOFTWARE",
                          "Stale data blocks signals", "FAIL",
                          f"{violations} signals created on stale data, {early} created before "
                          f"their trigger bar closed (of {total})")
    return _save_check(db, gate_id, "SOFTWARE",
                      "Stale data blocks signals", "PASS",
                      f"All {total} signals were created within {lag_limit_s // 60} min after "
                      "their trigger bar closed")
