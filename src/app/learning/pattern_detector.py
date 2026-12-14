"""
Pattern detector — groups trades by symbol/setup/regime and detects patterns.

Rules:
- MIN_SAMPLE_SIZE = 10 is a display threshold, NOT statistical significance.
- With 10-30 trades, results may be noisy. No strategy changes from small samples.
- Confidence labels (LOW/MEDIUM/HIGH) reflect sample size, NOT p-values.
"""

from datetime import datetime, timezone

import structlog
from sqlalchemy.orm import Session

from app.database.database import SessionLocal
from app.database.models import LearningInsight, TradeOutcome

logger = structlog.get_logger()

MIN_SAMPLE_SIZE = 10  # Minimum to surface a pattern for observation
MEDIUM_SAMPLE = 30
HIGH_SAMPLE = 50


def _confidence_label(n: int) -> str:
    """Sample-size-based confidence label. NOT statistical significance."""
    if n >= HIGH_SAMPLE:
        return "HIGH"
    elif n >= MEDIUM_SAMPLE:
        return "MEDIUM"
    return "LOW"


def _group_metrics(outcomes: list[TradeOutcome]) -> dict:
    """Calculate quick metrics for a group."""
    if not outcomes:
        return {}

    wins = [o for o in outcomes if (o.net_pnl or 0) > 0]
    r_multiples = [o.r_multiple for o in outcomes if o.r_multiple is not None]

    total = len(outcomes)
    win_rate = (len(wins) / total * 100) if total else 0
    expectancy = (sum(r_multiples) / len(r_multiples)) if r_multiples else 0
    total_pnl = sum(o.net_pnl or 0 for o in outcomes)

    return {
        "total": total,
        "win_rate": round(win_rate, 2),
        "expectancy_r": round(expectancy, 4),
        "total_pnl": round(total_pnl, 2),
        "confidence": _confidence_label(total),
    }


def detect_patterns(run_id: int, population: str = "EXECUTED") -> list[dict]:
    """
    Detect patterns by grouping outcomes along different dimensions.
    Returns insights that meet minimum sample size.
    """
    db = SessionLocal()
    try:
        outcomes = (
            db.query(TradeOutcome)
            .filter_by(population=population)
            .order_by(TradeOutcome.created_at.asc())
            .all()
        )

        if len(outcomes) < MIN_SAMPLE_SIZE:
            logger.info("Insufficient trades for pattern detection", count=len(outcomes))
            return []

        insights = []

        # 1. By symbol
        symbols = set(o.symbol for o in outcomes)
        for symbol in symbols:
            group = [o for o in outcomes if o.symbol == symbol]
            if len(group) >= MIN_SAMPLE_SIZE:
                metrics = _group_metrics(group)
                insight = _create_insight(
                    db, run_id,
                    category="PATTERN",
                    title=f"{symbol} performance pattern",
                    description=f"{symbol}: {metrics['total']} trades, {metrics['win_rate']}% win rate, {metrics['expectancy_r']}R expectancy",
                    evidence=str(metrics),
                    symbol=symbol,
                    sample_size=metrics["total"],
                    confidence=metrics["confidence"],
                    metric_name="expectancy_r",
                    metric_value=metrics["expectancy_r"],
                )
                insights.append(insight)

        # 2. By market regime
        regimes = set(o.market_regime for o in outcomes if o.market_regime)
        for regime in regimes:
            group = [o for o in outcomes if o.market_regime == regime]
            if len(group) >= MIN_SAMPLE_SIZE:
                metrics = _group_metrics(group)
                insight = _create_insight(
                    db, run_id,
                    category="REGIME",
                    title=f"Performance in {regime}",
                    description=f"{regime}: {metrics['total']} trades, {metrics['win_rate']}% win rate, {metrics['expectancy_r']}R expectancy",
                    evidence=str(metrics),
                    market_regime=regime,
                    sample_size=metrics["total"],
                    confidence=metrics["confidence"],
                    metric_name="expectancy_r",
                    metric_value=metrics["expectancy_r"],
                )
                insights.append(insight)

        # 3. By score quartile (entry quality)
        scored = [o for o in outcomes if o.score_total is not None]
        if len(scored) >= MIN_SAMPLE_SIZE:
            scored_sorted = sorted(scored, key=lambda o: o.score_total)
            mid = len(scored_sorted) // 2
            low_score = scored_sorted[:mid]
            high_score = scored_sorted[mid:]

            low_metrics = _group_metrics(low_score)
            high_metrics = _group_metrics(high_score)

            if low_metrics and high_metrics:
                insight = _create_insight(
                    db, run_id,
                    category="ENTRY_QUALITY",
                    title="Score vs performance comparison",
                    description=(
                        f"Low-score signals ({low_metrics['total']}): {low_metrics['expectancy_r']}R | "
                        f"High-score signals ({high_metrics['total']}): {high_metrics['expectancy_r']}R"
                    ),
                    evidence=f"low={low_metrics}, high={high_metrics}",
                    sample_size=len(scored),
                    confidence=_confidence_label(len(scored)),
                    metric_name="score_quality_gap",
                    metric_value=high_metrics["expectancy_r"] - low_metrics["expectancy_r"],
                )
                insights.append(insight)

        # 4. By exit reason (timing/exit behavior)
        exit_reasons = set(o.exit_reason for o in outcomes if o.exit_reason)
        for reason in exit_reasons:
            group = [o for o in outcomes if o.exit_reason == reason]
            if len(group) >= MIN_SAMPLE_SIZE:
                metrics = _group_metrics(group)
                insight = _create_insight(
                    db, run_id,
                    category="EXIT",
                    title=f"Exit pattern: {reason}",
                    description=f"{reason}: {metrics['total']} trades, avg PnL {metrics['total_pnl'] / metrics['total']:.2f} USDT",
                    evidence=str(metrics),
                    sample_size=metrics["total"],
                    confidence=metrics["confidence"],
                    metric_name="avg_pnl_per_trade",
                    metric_value=metrics["total_pnl"] / metrics["total"] if metrics["total"] else 0,
                )
                insights.append(insight)

        # 5. Volume ratio at entry
        with_volume = [o for o in outcomes if o.score_volume is not None]
        if len(with_volume) >= MIN_SAMPLE_SIZE:
            mid = len(with_volume) // 2
            vol_sorted = sorted(with_volume, key=lambda o: o.score_volume)
            low_vol = vol_sorted[:mid]
            high_vol = vol_sorted[mid:]

            low_m = _group_metrics(low_vol)
            high_m = _group_metrics(high_vol)

            if low_m and high_m:
                insight = _create_insight(
                    db, run_id,
                    category="VOLUME",
                    title="Volume score vs performance",
                    description=(
                        f"Low volume score ({low_m['total']}): {low_m['expectancy_r']}R | "
                        f"High volume score ({high_m['total']}): {high_m['expectancy_r']}R"
                    ),
                    evidence=f"low_vol={low_m}, high_vol={high_m}",
                    sample_size=len(with_volume),
                    confidence=_confidence_label(len(with_volume)),
                    metric_name="volume_quality_gap",
                    metric_value=high_m["expectancy_r"] - low_m["expectancy_r"],
                )
                insights.append(insight)

        db.commit()
        return [{"id": i.id, "category": i.category, "title": i.title} for i in insights if isinstance(i, LearningInsight)]

    except Exception as e:
        db.rollback()
        logger.error("Pattern detection failed", error=str(e))
        return []
    finally:
        db.close()


def _create_insight(
    db: Session,
    run_id: int,
    category: str,
    title: str,
    description: str,
    evidence: str,
    sample_size: int,
    confidence: str,
    metric_name: str | None = None,
    metric_value: float | None = None,
    symbol: str | None = None,
    setup_type: str | None = None,
    market_regime: str | None = None,
) -> LearningInsight:
    insight = LearningInsight(
        run_id=run_id,
        category=category,
        title=title,
        description=description,
        evidence=evidence,
        symbol=symbol,
        setup_type=setup_type,
        market_regime=market_regime,
        sample_size=sample_size,
        confidence=confidence,
        metric_name=metric_name,
        metric_value=metric_value,
    )
    db.add(insight)
    return insight
