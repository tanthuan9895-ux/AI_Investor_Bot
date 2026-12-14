"""
Multi-timeframe trend detection.
All calculations are deterministic — no LLM involvement.

Trend rules:
- 1D: Primary trend direction (EMA20 > EMA50, price > EMA200 = UP)
- 4H: Pullback detection while trend structure intact
- 1H: Entry confirmation
"""

from dataclasses import dataclass
from datetime import datetime

import structlog

logger = structlog.get_logger()


@dataclass
class TrendState:
    """Trend assessment for a single timeframe."""
    timeframe: str
    direction: str  # UP / DOWN / NEUTRAL
    strength: float  # 0-100
    ema_20: float | None
    ema_50: float | None
    ema_200: float | None
    price: float
    rsi: float | None
    description: str


@dataclass
class PullbackState:
    """Pullback assessment on 4H timeframe."""
    is_pullback: bool
    quality: float  # 0-100
    depth_pct: float  # How deep the pullback is relative to trend
    near_ema_20: bool
    near_ema_50: bool
    structure_intact: bool
    description: str


@dataclass
class EntryConfirmation:
    """1H entry confirmation."""
    confirmed: bool
    strength: float  # 0-100
    macd_bullish: bool
    rsi_favorable: bool
    volume_confirming: bool
    description: str


def detect_trend_1d(indicators: dict) -> TrendState:
    """
    Detect primary trend from 1D indicators.

    UP: EMA20 > EMA50 AND price > EMA200
    DOWN: EMA20 < EMA50 AND price < EMA200
    NEUTRAL: mixed signals
    """
    ema_20 = indicators.get("ema_20")
    ema_50 = indicators.get("ema_50")
    ema_200 = indicators.get("ema_200")
    price = indicators.get("close")
    rsi = indicators.get("rsi_14")

    if not all([ema_20, ema_50, ema_200, price]):
        return TrendState(
            timeframe="1d", direction="NEUTRAL", strength=0,
            ema_20=ema_20, ema_50=ema_50, ema_200=ema_200,
            price=price or 0, rsi=rsi,
            description="Insufficient indicator data",
        )

    strength = 0
    reasons = []

    # EMA alignment
    if ema_20 > ema_50:
        strength += 30
        reasons.append("EMA20 > EMA50")
    elif ema_20 < ema_50:
        strength -= 30
        reasons.append("EMA20 < EMA50")

    # Price vs EMA200
    if price > ema_200:
        strength += 25
        reasons.append("Price > EMA200")
    elif price < ema_200:
        strength -= 25
        reasons.append("Price < EMA200")

    # EMA50 vs EMA200 (longer-term trend)
    if ema_50 > ema_200:
        strength += 20
        reasons.append("EMA50 > EMA200")
    elif ema_50 < ema_200:
        strength -= 20
        reasons.append("EMA50 < EMA200")

    # RSI context
    if rsi:
        if rsi > 50:
            strength += 15
            reasons.append(f"RSI {rsi:.1f} > 50")
        elif rsi < 50:
            strength -= 15
            reasons.append(f"RSI {rsi:.1f} < 50")

    # EMA spread (trend momentum)
    ema_spread = abs(ema_20 - ema_50) / ema_50 * 100
    if ema_spread > 1.0:
        strength += 10 * (1 if ema_20 > ema_50 else -1)
        reasons.append(f"EMA spread {ema_spread:.2f}%")

    # Classify
    if strength >= 40:
        direction = "UP"
    elif strength <= -40:
        direction = "DOWN"
    else:
        direction = "NEUTRAL"

    # Normalize strength to 0-100
    norm_strength = min(100, max(0, abs(strength)))

    return TrendState(
        timeframe="1d",
        direction=direction,
        strength=norm_strength,
        ema_20=ema_20,
        ema_50=ema_50,
        ema_200=ema_200,
        price=price,
        rsi=rsi,
        description=f"1D {direction} ({norm_strength:.0f}): {', '.join(reasons)}",
    )


def detect_pullback_4h(indicators: dict, trend_1d: TrendState) -> PullbackState:
    """
    Detect pullback on 4H timeframe.

    For UP trend: price pulling back toward EMA20/50 on 4H while structure intact.
    For DOWN trend: price bouncing up toward EMA20/50 on 4H.
    """
    ema_20 = indicators.get("ema_20")
    ema_50 = indicators.get("ema_50")
    ema_200 = indicators.get("ema_200")
    price = indicators.get("close")
    rsi = indicators.get("rsi_14")
    atr = indicators.get("atr_14")

    if not all([ema_20, ema_50, price]):
        return PullbackState(
            is_pullback=False, quality=0, depth_pct=0,
            near_ema_20=False, near_ema_50=False, structure_intact=False,
            description="Insufficient 4H data",
        )

    if trend_1d.direction == "NEUTRAL":
        return PullbackState(
            is_pullback=False, quality=0, depth_pct=0,
            near_ema_20=False, near_ema_50=False, structure_intact=False,
            description="No clear 1D trend for pullback detection",
        )

    # Calculate proximity to EMAs (using ATR if available, else percentage)
    threshold = atr * 0.5 if atr else price * 0.005

    near_ema_20 = abs(price - ema_20) <= threshold
    near_ema_50 = abs(price - ema_50) <= threshold

    quality = 0
    reasons = []

    if trend_1d.direction == "UP":
        # For uptrend: price should be pulling back (below recent highs, near EMAs)
        if price <= ema_20:
            quality += 30
            reasons.append("Price at/below 4H EMA20")
        elif near_ema_20:
            quality += 20
            reasons.append("Price near 4H EMA20")

        if near_ema_50 and price >= ema_50:
            quality += 25
            reasons.append("Price near 4H EMA50 (support)")

        # Structure intact: EMA20 still > EMA50 on 4H, price above EMA200
        structure_intact = ema_20 >= ema_50 * 0.998  # small tolerance
        if ema_200 and price > ema_200:
            structure_intact = structure_intact and True
            quality += 15
            reasons.append("Above 4H EMA200")

        # RSI in pullback zone (not oversold, not overbought)
        if rsi:
            if 35 <= rsi <= 55:
                quality += 20
                reasons.append(f"RSI {rsi:.1f} in pullback zone")
            elif rsi < 35:
                quality += 10
                reasons.append(f"RSI {rsi:.1f} oversold")

        depth_pct = ((ema_20 - price) / ema_20 * 100) if ema_20 else 0
        is_pullback = quality >= 30 and (near_ema_20 or near_ema_50 or price <= ema_20)

    else:  # DOWN trend
        if price >= ema_20:
            quality += 30
            reasons.append("Price at/above 4H EMA20")
        elif near_ema_20:
            quality += 20
            reasons.append("Price near 4H EMA20")

        if near_ema_50 and price <= ema_50:
            quality += 25
            reasons.append("Price near 4H EMA50 (resistance)")

        structure_intact = ema_20 <= ema_50 * 1.002
        if ema_200 and price < ema_200:
            structure_intact = structure_intact and True
            quality += 15
            reasons.append("Below 4H EMA200")

        if rsi:
            if 45 <= rsi <= 65:
                quality += 20
                reasons.append(f"RSI {rsi:.1f} in pullback zone")

        depth_pct = ((price - ema_20) / ema_20 * 100) if ema_20 else 0
        is_pullback = quality >= 30 and (near_ema_20 or near_ema_50 or price >= ema_20)

    return PullbackState(
        is_pullback=is_pullback,
        quality=min(100, quality),
        depth_pct=abs(depth_pct),
        near_ema_20=near_ema_20,
        near_ema_50=near_ema_50,
        structure_intact=structure_intact,
        description=f"4H pullback {'YES' if is_pullback else 'NO'} ({quality:.0f}): {', '.join(reasons) or 'no signals'}",
    )


def confirm_entry_1h(indicators: dict, trend_1d: TrendState) -> EntryConfirmation:
    """
    1H entry confirmation using MACD, RSI, and volume.

    For LONG: MACD turning bullish, RSI recovering, volume picking up.
    For SHORT: MACD turning bearish, RSI rolling over, volume picking up.
    """
    macd_hist = indicators.get("macd_histogram")
    rsi = indicators.get("rsi_14")
    volume_ratio = indicators.get("volume_ratio")
    macd_line = indicators.get("macd_line")
    macd_signal = indicators.get("macd_signal")

    strength = 0
    reasons = []

    if trend_1d.direction == "UP":
        # MACD confirmation
        macd_bullish = False
        if macd_hist is not None and macd_hist > 0:
            strength += 35
            macd_bullish = True
            reasons.append("MACD histogram positive")
        elif macd_line is not None and macd_signal is not None and macd_line > macd_signal:
            strength += 25
            macd_bullish = True
            reasons.append("MACD line > signal")

        # RSI
        rsi_favorable = False
        if rsi is not None:
            if 40 <= rsi <= 65:
                strength += 30
                rsi_favorable = True
                reasons.append(f"RSI {rsi:.1f} favorable for long")
            elif rsi > 65:
                strength += 10
                rsi_favorable = True
                reasons.append(f"RSI {rsi:.1f} strong but watch overbought")

        # Volume
        volume_confirming = False
        if volume_ratio is not None and volume_ratio > 1.0:
            strength += 25
            volume_confirming = True
            reasons.append(f"Volume ratio {volume_ratio:.2f}x above average")
        elif volume_ratio is not None and volume_ratio > 0.8:
            strength += 10
            volume_confirming = True
            reasons.append(f"Volume ratio {volume_ratio:.2f}x adequate")

    else:  # DOWN
        macd_bullish = False
        if macd_hist is not None and macd_hist < 0:
            strength += 35
            reasons.append("MACD histogram negative")
        elif macd_line is not None and macd_signal is not None and macd_line < macd_signal:
            strength += 25
            reasons.append("MACD line < signal")

        rsi_favorable = False
        if rsi is not None:
            if 35 <= rsi <= 60:
                strength += 30
                rsi_favorable = True
                reasons.append(f"RSI {rsi:.1f} favorable for short")

        volume_confirming = False
        if volume_ratio is not None and volume_ratio > 1.0:
            strength += 25
            volume_confirming = True
            reasons.append(f"Volume ratio {volume_ratio:.2f}x above average")

    confirmed = strength >= 50

    return EntryConfirmation(
        confirmed=confirmed,
        strength=min(100, strength),
        macd_bullish=macd_bullish,
        rsi_favorable=rsi_favorable,
        volume_confirming=volume_confirming,
        description=f"1H entry {'CONFIRMED' if confirmed else 'NOT confirmed'} ({strength:.0f}): {', '.join(reasons) or 'no signals'}",
    )
