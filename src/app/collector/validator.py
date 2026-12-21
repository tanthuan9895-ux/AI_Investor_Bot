"""Data validation for OHLCV candles — catches gaps, duplicates, and malformed data."""

from datetime import datetime, timedelta, timezone

import structlog

logger = structlog.get_logger()

# Expected candle intervals in minutes
INTERVAL_MINUTES = {
    "1h": 60,
    "4h": 240,
    "1d": 1440,
}

# Grace period after a candle closes before it MUST be in the database.
# Collection runs every 5 min (1h), 15 min (4h) and 60 min (1d).
COLLECTION_GRACE = {
    "1h": timedelta(minutes=15),
    "4h": timedelta(minutes=45),
    "1d": timedelta(hours=2),
}

# Maximum allowed age of the newest CLOSED candle's close. The newest closed bar is
# legitimately up to one interval old (e.g. a 1D bar closed at 00:00 UTC is the newest
# one until the next midnight), so the limit is one interval + the collection grace.
# Exceeding it means a bar that should already have closed is missing.
MAX_STALENESS = {
    tf: timedelta(minutes=INTERVAL_MINUTES[tf]) + grace for tf, grace in COLLECTION_GRACE.items()
}


class ValidationResult:
    def __init__(self):
        self.valid_candles: list[dict] = []
        self.duplicates: int = 0
        self.gaps: list[tuple[datetime, datetime]] = []
        self.malformed: list[dict] = []
        self.out_of_order: int = 0

    @property
    def is_clean(self) -> bool:
        return self.duplicates == 0 and len(self.gaps) == 0 and len(self.malformed) == 0

    def summary(self) -> dict:
        return {
            "valid": len(self.valid_candles),
            "duplicates": self.duplicates,
            "gaps": len(self.gaps),
            "malformed": len(self.malformed),
            "out_of_order": self.out_of_order,
            "is_clean": self.is_clean,
        }


def validate_candle(candle: dict) -> str | None:
    """Validate a single candle. Returns error message or None if valid."""
    required = ["open_time", "close_time", "open", "high", "low", "close", "volume"]
    for field in required:
        if field not in candle or candle[field] is None:
            return f"Missing field: {field}"

    o, h, l, c = candle["open"], candle["high"], candle["low"], candle["close"]

    if any(v < 0 for v in [o, h, l, c, candle["volume"]]):
        return "Negative price or volume"

    if h < l:
        return f"High ({h}) < Low ({l})"

    if h < o or h < c:
        return f"High ({h}) not the highest"

    if l > o or l > c:
        return f"Low ({l}) not the lowest"

    if candle["open_time"] >= candle["close_time"]:
        return "open_time >= close_time"

    return None


def validate_candles(candles: list[dict], timeframe: str) -> ValidationResult:
    """
    Validate a batch of candles for a given timeframe.
    Checks: malformed data, duplicates, gaps, ordering.
    """
    result = ValidationResult()
    interval_min = INTERVAL_MINUTES.get(timeframe)

    if not candles:
        return result

    # Sort by open_time
    sorted_candles = sorted(candles, key=lambda c: c["open_time"])

    # Check for out-of-order
    for i in range(1, len(candles)):
        if candles[i]["open_time"] < candles[i - 1]["open_time"]:
            result.out_of_order += 1

    seen_times: set[datetime] = set()

    for i, candle in enumerate(sorted_candles):
        # Validate individual candle
        error = validate_candle(candle)
        if error:
            result.malformed.append({"candle": candle, "error": error})
            logger.warning("Malformed candle", open_time=candle.get("open_time"), error=error)
            continue

        # Check duplicates
        ot = candle["open_time"]
        if ot in seen_times:
            result.duplicates += 1
            continue
        seen_times.add(ot)

        # Check gaps (compare with previous valid candle)
        if interval_min and result.valid_candles:
            prev_time = result.valid_candles[-1]["open_time"]
            expected_next = prev_time + timedelta(minutes=interval_min)
            if ot > expected_next:
                result.gaps.append((prev_time, ot))
                logger.warning(
                    "Gap detected",
                    timeframe=timeframe,
                    after=prev_time.isoformat(),
                    before=ot.isoformat(),
                    missing_candles=int((ot - expected_next).total_seconds() / 60 / interval_min),
                )

        result.valid_candles.append(candle)

    return result


def check_data_freshness(
    latest_closed_open_time: datetime | None,
    timeframe: str,
    now: datetime | None = None,
) -> dict:
    """
    Check if the newest CLOSED candle is recent enough for signal generation.

    Staleness is measured from that candle's close (open_time + interval), not from
    its open, so a forming candle can never make stale history look fresh.
    """
    now = now or datetime.now(timezone.utc)
    max_stale = MAX_STALENESS[timeframe]

    if latest_closed_open_time is None:
        return {
            "is_fresh": False,
            "latest_open_time": None,
            "latest_close_time": None,
            "staleness_seconds": -1,
            "max_staleness_seconds": int(max_stale.total_seconds()),
            "message": "No closed candles collected yet",
        }

    closed_at = latest_closed_open_time + timedelta(minutes=INTERVAL_MINUTES[timeframe])
    staleness = now - closed_at
    is_fresh = staleness <= max_stale

    return {
        "is_fresh": is_fresh,
        "latest_open_time": latest_closed_open_time.isoformat(),
        "latest_close_time": closed_at.isoformat(),
        "staleness_seconds": int(staleness.total_seconds()),
        "max_staleness_seconds": int(max_stale.total_seconds()),
        "message": "Fresh" if is_fresh else f"STALE — no signals allowed ({timeframe})",
    }
