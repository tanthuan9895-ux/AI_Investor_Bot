"""Trade-plan rules shared by live signal generation and backtests (one source of truth).

Defaults reproduce the original v1 rules: stop = 1.5 x ATR(14) of the 1h bar, no volume
filter. Candidate versions created by experiments may change them through StrategyConfig.
"""

DEFAULT_STOP_ATR_MULTIPLIER = 1.5
DEFAULT_STOP_ATR_TIMEFRAME = "1h"


def stop_distance(config, atr_1h: float | None, atr_4h: float | None) -> float | None:
    """Distance from entry to stop. '1h' uses ATR(1h), falling back to ATR(4h) when the 1h
    value is missing (the backtester's historical behaviour); '4h' uses ATR(4h) only."""
    mult = getattr(config, "stop_atr_multiplier", None) or DEFAULT_STOP_ATR_MULTIPLIER
    tf = getattr(config, "stop_atr_timeframe", None) or DEFAULT_STOP_ATR_TIMEFRAME
    atr = atr_4h if tf == "4h" else (atr_1h or atr_4h)
    if not atr or atr <= 0:
        return None
    return atr * mult


def volume_ok(config, volume_ratio: float | None) -> bool:
    """Optional minimum 1h volume ratio (volume / its 20-bar average)."""
    minimum = getattr(config, "min_volume_ratio", None)
    if minimum is None:
        return True
    return volume_ratio is not None and volume_ratio >= minimum


def position_size(config, equity: float, risk_per_unit: float) -> tuple[float, float]:
    """(quantity in base units, planned risk in quote) for one trade.

    quantity = equity x risk_per_trade_pct / risk per unit, then capped so the notional
    (quantity x entry) is at most max_position_pct of equity when that is set. Under the
    cap the planned risk shrinks accordingly; the caller multiplies by the entry price.
    """
    risk = equity * (config.risk_per_trade_pct / 100)
    return risk / risk_per_unit, risk


def cap_quantity(config, equity: float, quantity: float, entry: float) -> float:
    cap_pct = getattr(config, "max_position_pct", None)
    if cap_pct is None or entry <= 0:
        return quantity
    return min(quantity, equity * cap_pct / 100 / entry)
