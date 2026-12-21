"""Stop/target exit rule shared by the backtester and paper trading.

- Price opened through a level: filled at the open (gap), not at the level.
- Both levels inside one bar: stop first (conservative; intrabar order unknown).
"""


def exit_hit(direction: str, stop: float, target: float, open_: float, high: float, low: float):
    """Return (reference_price, reason) or None. reason: SL / TP / SL_GAP / TP_GAP."""
    if direction == "LONG":
        if open_ <= stop:
            return open_, "SL_GAP"
        if open_ >= target:
            return open_, "TP_GAP"
        if low <= stop:
            return stop, "SL"
        if high >= target:
            return target, "TP"
    else:
        if open_ >= stop:
            return open_, "SL_GAP"
        if open_ <= target:
            return open_, "TP_GAP"
        if high >= stop:
            return stop, "SL"
        if low <= target:
            return target, "TP"
    return None


def price_hit(direction: str, stop: float, target: float, price: float):
    """A single observed price (e.g. a snapshot mid) at or beyond a level."""
    if direction == "LONG":
        if price <= stop:
            return price, "SL"
        if price >= target:
            return price, "TP"
    else:
        if price >= stop:
            return price, "SL"
        if price <= target:
            return price, "TP"
    return None
