"""Stable codes for the free-text reasons stored on signals (read side only).

The strategy, risk and approval code keep writing their English sentences unchanged; this
module only classifies those sentences so clients can translate them without parsing text.
Unknown text maps to "OTHER" and the original sentence is always returned alongside.
"""

import re

_PATTERNS: list[tuple[str, re.Pattern]] = [
    ("MAX_POSITIONS", re.compile(r"max positions reached", re.I)),
    ("RISK_PER_TRADE", re.compile(r"signal risk .* > max", re.I)),
    ("AGGREGATE_RISK", re.compile(r"aggregate risk would be", re.I)),
    ("INSUFFICIENT_CASH", re.compile(r"insufficient virtual cash", re.I)),
    ("LOW_REWARD_RISK", re.compile(r"r:r .* < minimum", re.I)),
    ("DUPLICATE_POSITION", re.compile(r"already have an open", re.I)),
    ("SHORT_DISABLED", re.compile(r"short (is )?not executable on spot", re.I)),
    ("SCORE_NOT_APPROVABLE", re.compile(r"score class .* is not approvable", re.I)),
    ("SUPERSEDED", re.compile(r"superseded by newer signal", re.I)),
    ("ENTRY_REJECTED", re.compile(r"simulated entry rejected", re.I)),
    ("EXPIRED", re.compile(r"\bexpired\b", re.I)),
]


def reason_code(text: str | None) -> str | None:
    """Code for a stored reason sentence; None when there is no reason."""
    if not text:
        return None
    for code, pattern in _PATTERNS:
        if pattern.search(text):
            return code
    return "OTHER"


def with_reason_code(signal: dict) -> dict:
    """Copy of a signal dict with `rejection_code` added next to `rejection_reason`."""
    return {**signal, "rejection_code": reason_code(signal.get("rejection_reason"))}
