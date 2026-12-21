"""Funding of USD-M perpetual positions (pure, no I/O).

SHORT trades are simulated as 1x USD-M perpetual positions. At every funding event a
position of signed quantity q (LONG > 0, SHORT < 0) receives

    payment = -q * funding_rate * mark_price

so a SHORT receives funding when the rate is positive and pays when it is negative.

Settlement convention: a position takes part in an event iff it is open at the event
instant, i.e. entry_time < funding_time <= exit_time. Binance stamps funding a few ms after
the hour (e.g. 08:00:00.004), so a position entered at 08:00:00 takes part and one closed
at 08:00:00 does not.

Mark price: the event's own mark price (OBSERVED). Binance's oldest records have none;
then the caller's fallback (the last closed 1h spot close at the event time) is used and
counted as ASSUMED.
"""

import bisect
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Callable

ZERO = Decimal(0)
# Coverage check: every Binance USD-M symbol settles at least every 8 hours.
MAX_FUNDING_INTERVAL = timedelta(hours=8)

FUNDING_DATA_INCOMPLETE = "FUNDING_DATA_INCOMPLETE"
FUNDING_MARK_ASSUMED = "FUNDING_MARK_FROM_SPOT_CANDLE"


@dataclass(frozen=True)
class FundingEvent:
    time: datetime
    rate: Decimal
    mark_price: Decimal | None


@dataclass
class FundingResult:
    amount: Decimal = ZERO          # + received, - paid (quote currency)
    events: int = 0
    assumed_marks: int = 0
    complete: bool = True           # False: data does not cover the holding period
    warnings: list = field(default_factory=list)


class FundingSeries:
    """Funding events of one symbol, sorted by time."""

    def __init__(self, events: list[FundingEvent]):
        self.events = sorted(events, key=lambda e: e.time)
        self.times = [e.time for e in self.events]

    def __len__(self):
        return len(self.events)

    def between(self, start: datetime, end: datetime) -> list[FundingEvent]:
        """Events with start < time <= end."""
        lo = bisect.bisect_right(self.times, start)
        hi = bisect.bisect_right(self.times, end)
        return self.events[lo:hi]

    def covers(self, start: datetime, end: datetime) -> bool:
        """True if the stored data spans the period: the first stored event is no later
        than start + MAX_INTERVAL (data had begun) and the last no earlier than
        end - MAX_INTERVAL (data is not behind)."""
        if not self.events:
            return False
        return (self.times[0] <= start + MAX_FUNDING_INTERVAL
                and self.times[-1] >= end - MAX_FUNDING_INTERVAL)


def settle(series: FundingSeries | None, *, direction: str, quantity, entry_time: datetime,
           exit_time: datetime,
           mark_fallback: Callable[[datetime], Decimal | None] | None = None) -> FundingResult:
    """Funding received (+) or paid (-) by a position held over (entry_time, exit_time]."""
    res = FundingResult()
    if series is None or not series.covers(entry_time, exit_time):
        res.complete = False
        res.warnings.append(FUNDING_DATA_INCOMPLETE)
        if series is None:
            return res
    q = Decimal(repr(float(quantity))) if not isinstance(quantity, Decimal) else quantity
    signed_q = q if direction == "LONG" else -q
    for ev in series.between(entry_time, exit_time):
        mark = ev.mark_price
        if mark is None:
            mark = mark_fallback(ev.time) if mark_fallback else None
            if mark is None:
                res.complete = False
                if FUNDING_DATA_INCOMPLETE not in res.warnings:
                    res.warnings.append(FUNDING_DATA_INCOMPLETE)
                continue
            res.assumed_marks += 1
        res.amount += -signed_q * ev.rate * mark
        res.events += 1
    if res.assumed_marks and FUNDING_MARK_ASSUMED not in res.warnings:
        res.warnings.append(FUNDING_MARK_ASSUMED)
    return res
