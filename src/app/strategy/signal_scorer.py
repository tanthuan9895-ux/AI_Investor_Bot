"""
Signal scoring and classification engine.
Deterministic scoring: trend(25), pullback(25), momentum(20), volume(15), R:R(15).
Statuses: REJECT, WATCHLIST, TRADE_PROPOSAL, STRONG_PROPOSAL.
"""

from dataclasses import dataclass

import structlog

from app.strategy.trend_detector import EntryConfirmation, PullbackState, TrendState

logger = structlog.get_logger()


@dataclass
class SignalScore:
    """Complete signal score breakdown."""
    total: float
    trend: float
    pullback: float
    momentum: float
    volume: float
    rr: float
    status: str  # REJECT / WATCHLIST / TRADE_PROPOSAL / STRONG_PROPOSAL
    description: str


@dataclass
class ScoreWeights:
    trend: float = 25.0
    pullback: float = 25.0
    momentum: float = 20.0
    volume: float = 15.0
    rr: float = 15.0


@dataclass
class ScoreThresholds:
    reject_below: float = 40.0
    watchlist_below: float = 60.0
    strong_above: float = 80.0


def score_signal(
    trend_1d: TrendState,
    pullback_4h: PullbackState,
    entry_1h: EntryConfirmation,
    planned_rr: float,
    volume_ratio: float | None,
    weights: ScoreWeights | None = None,
    thresholds: ScoreThresholds | None = None,
) -> SignalScore:
    """
    Score a potential trade signal across all dimensions.

    All inputs are deterministic values from the indicator engine.
    Scores are NOT win probabilities.
    """
    w = weights or ScoreWeights()
    t = thresholds or ScoreThresholds()

    # 1. Trend score (0-100, then weighted)
    trend_raw = trend_1d.strength
    trend_score = (trend_raw / 100) * w.trend

    # 2. Pullback quality score
    pullback_raw = pullback_4h.quality if pullback_4h.is_pullback else 0
    # Bonus for structure intact
    if pullback_4h.structure_intact:
        pullback_raw = min(100, pullback_raw + 10)
    pullback_score = (pullback_raw / 100) * w.pullback

    # 3. Momentum score (from 1H confirmation)
    momentum_raw = entry_1h.strength
    momentum_score = (momentum_raw / 100) * w.momentum

    # 4. Volume score
    volume_raw = 0
    if volume_ratio is not None:
        if volume_ratio >= 1.5:
            volume_raw = 100
        elif volume_ratio >= 1.2:
            volume_raw = 80
        elif volume_ratio >= 1.0:
            volume_raw = 60
        elif volume_ratio >= 0.8:
            volume_raw = 40
        else:
            volume_raw = 20
    volume_score = (volume_raw / 100) * w.volume

    # 5. R:R score
    rr_raw = 0
    if planned_rr >= 3.0:
        rr_raw = 100
    elif planned_rr >= 2.5:
        rr_raw = 85
    elif planned_rr >= 2.0:
        rr_raw = 70
    elif planned_rr >= 1.5:
        rr_raw = 40
    else:
        rr_raw = 10  # Below minimum R:R
    rr_score = (rr_raw / 100) * w.rr

    total = trend_score + pullback_score + momentum_score + volume_score + rr_score

    # Classify
    if total < t.reject_below:
        status = "REJECT"
    elif total < t.watchlist_below:
        status = "WATCHLIST"
    elif total >= t.strong_above:
        status = "STRONG_PROPOSAL"
    else:
        status = "TRADE_PROPOSAL"

    description = (
        f"Score {total:.1f}/100 → {status} | "
        f"Trend:{trend_score:.1f} Pullback:{pullback_score:.1f} "
        f"Momentum:{momentum_score:.1f} Volume:{volume_score:.1f} R:R:{rr_score:.1f}"
    )

    return SignalScore(
        total=round(total, 2),
        trend=round(trend_score, 2),
        pullback=round(pullback_score, 2),
        momentum=round(momentum_score, 2),
        volume=round(volume_score, 2),
        rr=round(rr_score, 2),
        status=status,
        description=description,
    )
