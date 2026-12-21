"""Canonical cost-scenario parameters and their hash (shared by migration seeds and service).

Parameters are stored as JSON with decimal values as strings so they round-trip exactly.
The hash is SHA-256 over canonical JSON (sorted keys, no whitespace). A stored set whose
hash no longer matches its params has been edited in place, which is forbidden.
"""

import hashlib
import json
from decimal import Decimal

from app.costs.engine import Assumptions

DECIMAL_KEYS = (
    "spread_multiplier", "slippage_multiplier", "impact_k",
    "fallback_half_spread_bps", "fallback_slippage_bps",
)

# Seeded v1 scenarios. Fallback bps are UNCALIBRATED placeholders, used only when no
# order book snapshot exists and always tagged ASSUMED (calibrate in Step 3).
SCENARIOS_V1 = {
    "OPTIMISTIC": {
        "pay_fees_in_bnb": True, "spread_multiplier": "1.0", "slippage_multiplier": "1.0",
        "impact_k": "0", "fallback_half_spread_bps": "0.5", "fallback_slippage_bps": "0.5",
        "max_snapshot_age_seconds": 600, "account_tier": "REGULAR", "impact_lookback_bars": 20,
    },
    "NORMAL": {
        "pay_fees_in_bnb": False, "spread_multiplier": "1.0", "slippage_multiplier": "1.0",
        "impact_k": "0.5", "fallback_half_spread_bps": "1.0", "fallback_slippage_bps": "2.0",
        "max_snapshot_age_seconds": 600, "account_tier": "REGULAR", "impact_lookback_bars": 20,
    },
    "CONSERVATIVE": {
        "pay_fees_in_bnb": False, "spread_multiplier": "1.5", "slippage_multiplier": "1.5",
        "impact_k": "1.0", "fallback_half_spread_bps": "2.0", "fallback_slippage_bps": "5.0",
        "max_snapshot_age_seconds": 600, "account_tier": "REGULAR", "impact_lookback_bars": 20,
    },
}


def params_hash(params: dict) -> str:
    canonical = json.dumps(params, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


def to_assumptions(scenario: str, params: dict, assumption_set_id: int | None = None) -> Assumptions:
    return Assumptions(
        scenario=scenario,
        pay_fees_in_bnb=bool(params["pay_fees_in_bnb"]),
        spread_multiplier=Decimal(params["spread_multiplier"]),
        slippage_multiplier=Decimal(params["slippage_multiplier"]),
        impact_k=Decimal(params["impact_k"]),
        fallback_half_spread_bps=Decimal(params["fallback_half_spread_bps"]),
        fallback_slippage_bps=Decimal(params["fallback_slippage_bps"]),
        max_snapshot_age_seconds=int(params["max_snapshot_age_seconds"]),
        assumption_set_id=assumption_set_id,
    )
