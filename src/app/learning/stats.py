"""Small, dependency-light statistics for experiment verdicts.

Trades are not independent (re-entries cluster, symbols enter together), so evidence is
measured on CALENDAR WEEKS: the R of every trade entered in a week is summed across all
symbols, empty weeks count as 0, and uncertainty comes from a moving-block bootstrap of
those weekly sums (blocks of several weeks keep short-range dependence).

Paired comparison: candidate and baseline are evaluated on the same weeks, so the
difference cand_week - base_week removes the shared market effect.
"""

from datetime import datetime, timedelta

import numpy as np

WEEK = timedelta(days=7)


def weekly_sums(entries: list[tuple[datetime, float]], start: datetime, end: datetime) -> list[float]:
    """Sum of values per 7-day bin [start + k*7d, start + (k+1)*7d) covering [start, end)."""
    n = max(1, int(np.ceil((end - start) / WEEK)))
    out = [0.0] * n
    for t, v in entries:
        if start <= t < end:
            out[min(n - 1, int((t - start) / WEEK))] += float(v)
    return out


def block_bootstrap_means(values: list[float], block: int = 4, n_boot: int = 5000,
                          seed: int = 0) -> np.ndarray:
    """Bootstrap distribution of the mean (moving blocks of `block` consecutive values)."""
    x = np.asarray(values, dtype=float)
    n = len(x)
    if n == 0:
        return np.zeros(1)
    block = max(1, min(block, n))
    rng = np.random.default_rng(seed)
    n_blocks = int(np.ceil(n / block))
    starts = rng.integers(0, n - block + 1, size=(n_boot, n_blocks))
    idx = (starts[:, :, None] + np.arange(block)[None, None, :]).reshape(n_boot, -1)[:, :n]
    return x[idx].mean(axis=1)


def lower_bound(values: list[float], alpha: float, block: int = 4, n_boot: int = 5000,
                seed: int = 0) -> float:
    """One-sided (1 - alpha) lower confidence bound of the mean."""
    return float(np.quantile(block_bootstrap_means(values, block, n_boot, seed), alpha))


def paired_weekly(cand: list[tuple[datetime, float]], base: list[tuple[datetime, float]],
                  start: datetime, end: datetime, alpha: float, block: int = 4,
                  n_boot: int = 5000) -> dict:
    """Candidate vs baseline on the same calendar weeks (values in R)."""
    c = weekly_sums(cand, start, end)
    b = weekly_sums(base, start, end)
    d = [x - y for x, y in zip(c, b)]
    return {
        "weeks": len(d), "alpha": alpha, "block_weeks": block,
        "candidate_r_per_week": round(float(np.mean(c)), 4),
        "baseline_r_per_week": round(float(np.mean(b)), 4),
        "diff_r_per_week": round(float(np.mean(d)), 4),
        "diff_lower_bound": round(lower_bound(d, alpha, block, n_boot), 4),
        "candidate_lower_bound": round(lower_bound(c, alpha, block, n_boot), 4),
    }


def period_sums(entries: list[tuple[datetime, float]], months: int = 3) -> dict[str, float]:
    """Sum of values per calendar quarter (or `months`-month period), keyed 'YYYY-Qn'."""
    out: dict[str, float] = {}
    for t, v in entries:
        key = f"{t.year}-P{(t.month - 1) // months + 1}"
        out[key] = out.get(key, 0.0) + float(v)
    return dict(sorted(out.items()))
