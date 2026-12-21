"""
Historical backtesting engine.

Rules:
- Costs from the centralized Trading Cost Engine (fees, spread, slippage, impact) under
  NO_COSTS / OPTIMISTIC / NORMAL (primary) / CONSERVATIVE scenarios on identical trades
- Conservative intrabar assumption: SL hit first if ambiguous
- No look-ahead bias: strategy sees only data up to current bar
- Chronological train/test split for out-of-sample validation
- Walk-forward testing with rolling windows
"""

import bisect
from decimal import Decimal
from datetime import datetime, timedelta, timezone

import structlog

from app.database.database import SessionLocal
from app.database.models import (
    BacktestRun,
    Indicator,
    OHLCVCandle,
    StrategyConfig,
    WalkForwardWindow,
)

from app.costs.backtest import (
    NO_COSTS,
    CandleStats,
    TradePath,
    apply_costs,
    no_cost_scenario,
    sensitivity,
    trade_log,
)
from app.costs.service import backtest_scenarios, load_funding_series, record_leg
from app.strategy.exit_rules import exit_hit
from app.strategy.rules import in_cooldown, stop_distance, time_exit_due, volume_ok

logger = structlog.get_logger()

PRIMARY_SCENARIO = "NORMAL"
IMPACT_LOOKBACK_BARS = 20
TF_DELTA = {"1h": timedelta(hours=1), "4h": timedelta(hours=4), "1d": timedelta(days=1)}


def _as_utc(dt: datetime) -> datetime:
    """Treat naive datetimes (e.g. date-only strings from the UI) as UTC."""
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)

# Minimum bars needed to compute all indicators (EMA200 needs 200+)
MIN_WARMUP_BARS = 220


def run_backtest(
    symbol: str,
    strategy_version: int,
    start_date: datetime,
    end_date: datetime,
    data_split: str = "IN_SAMPLE",
) -> dict:
    """
    Run a backtest on historical data for a symbol.

    Uses stored CLOSED OHLCV candles and re-applies strategy logic bar-by-bar.
    Decisions are taken at the close of each 1H bar and may only use 1D/4H bars
    that had closed by then (no look-ahead into unfinished higher-timeframe bars).
    Naive datetimes are interpreted as UTC.
    """
    start_date = _as_utc(start_date)
    end_date = _as_utc(end_date)
    db = SessionLocal()
    try:
        config = db.query(StrategyConfig).filter_by(version=strategy_version).first()
        if not config:
            return {"error": f"Strategy version {strategy_version} not found"}
        if getattr(config, "strategy_type", "PULLBACK") != "PULLBACK":
            return {"error": f"Backtester replays the PULLBACK engine; v{strategy_version} is "
                             f"{config.strategy_type} (see docs/reports for its research backtest)"}

        # Create backtest record
        bt = BacktestRun(
            strategy_version=strategy_version,
            symbol=symbol.upper(),
            status="RUNNING",
            start_date=start_date,
            end_date=end_date,
            data_split=data_split,
            fee_model="fee_schedules @ trade time",
            slippage_model="cost scenarios (see cost_report)",
            intrabar_assumption="SL_FIRST",
        )
        db.add(bt)
        db.commit()
        db.refresh(bt)

        try:
            series = _load_series(db, symbol, start_date, end_date)
            candles = series["candles"]
            if len(candles) < MIN_WARMUP_BARS:
                bt.status = "FAILED"
                bt.error_message = f"Insufficient candles: {len(candles)} < {MIN_WARMUP_BARS}"
                db.commit()
                return {"error": bt.error_message, "backtest_id": bt.id}

            # 1) cost-free trade paths, 2) the same paths priced under every scenario
            paths = _simulate_bars(config=config, bt_start=start_date, **series)
            report, primary = _price_paths(db, bt, symbol.upper(), config, paths, candles)
            m = primary["metrics"]

            bt.total_trades = m["total_trades"]
            bt.win_count = m["win_count"]
            bt.loss_count = m["loss_count"]
            bt.win_rate = m["win_rate_pct"] if m["win_rate_pct"] is not None else 0
            bt.profit_factor = m["profit_factor"]
            bt.expectancy_r = m["expectancy_r"] if m["expectancy_r"] is not None else 0
            bt.net_pnl = m["net_pnl"]
            bt.max_drawdown_pct = m["max_drawdown_pct"]
            bt.total_fees = m["fees"]
            bt.gross_pnl = m["gross_pnl"]
            bt.total_costs = m["total_cost"]
            bt.net_return_pct = m["net_return_pct"]
            bt.cost_scenario = PRIMARY_SCENARIO
            bt.cost_report = report
            bt.status = "COMPLETED"
            bt.completed_at = datetime.now(timezone.utc)
            db.commit()

            logger.info("Backtest completed", backtest_id=bt.id, trades=m["total_trades"],
                        net_pnl=m["net_pnl"], gross_pnl=m["gross_pnl"])

            return {
                "backtest_id": bt.id,
                "status": "COMPLETED",
                "total_trades": m["total_trades"],
                "win_count": m["win_count"],
                "loss_count": m["loss_count"],
                "win_rate": bt.win_rate,
                "profit_factor": m["profit_factor"],
                "expectancy_r": bt.expectancy_r,
                "net_pnl": m["net_pnl"],
                "max_drawdown_pct": m["max_drawdown_pct"],
                "total_fees": m["fees"],
                "final_equity": m["final_equity"],
                "cost_report": report,
            }

        except Exception as e:
            bt.status = "FAILED"
            bt.error_message = str(e)
            bt.completed_at = datetime.now(timezone.utc)
            db.commit()
            logger.error("Backtest failed", backtest_id=bt.id, error=str(e))
            return {"error": str(e), "backtest_id": bt.id}

    finally:
        db.close()


def _load_series(db, symbol: str, start_date: datetime, end_date: datetime) -> dict:
    """Closed 1h candles + 1h/4h/1d indicators + higher-timeframe closes for a replay."""
    # Load all 1H candles for the backtest period (plus warmup)
    warmup_start = start_date - timedelta(days=30)  # extra warmup for indicators
    candles = (
        db.query(OHLCVCandle)
        .filter(
            OHLCVCandle.symbol == symbol.upper(),
            OHLCVCandle.timeframe == "1h",
            OHLCVCandle.is_closed.is_(True),
            OHLCVCandle.open_time >= warmup_start,
            OHLCVCandle.open_time <= end_date,
        )
        .order_by(OHLCVCandle.open_time.asc())
        .all()
    )

    # Load corresponding indicators
    indicators = (
        db.query(Indicator)
        .filter(
            Indicator.symbol == symbol.upper(),
            Indicator.timeframe == "1h",
            Indicator.open_time >= warmup_start,
            Indicator.open_time <= end_date,
        )
        .order_by(Indicator.open_time.asc())
        .all()
    )
    ind_map = {i.open_time: i for i in indicators}

    # Also load 1D and 4H indicators for multi-timeframe
    ind_1d = (
        db.query(Indicator)
        .filter(
            Indicator.symbol == symbol.upper(),
            Indicator.timeframe == "1d",
            Indicator.open_time >= warmup_start,
            Indicator.open_time <= end_date,
        )
        .order_by(Indicator.open_time.asc())
        .all()
    )
    ind_4h = (
        db.query(Indicator)
        .filter(
            Indicator.symbol == symbol.upper(),
            Indicator.timeframe == "4h",
            Indicator.open_time >= warmup_start,
            Indicator.open_time <= end_date,
        )
        .order_by(Indicator.open_time.asc())
        .all()
    )

    # Closes of the higher-timeframe bars (their own close, not the 1H close)
    def _closes(tf: str) -> dict:
        rows = (
            db.query(OHLCVCandle.open_time, OHLCVCandle.close)
            .filter(
                OHLCVCandle.symbol == symbol.upper(),
                OHLCVCandle.timeframe == tf,
                OHLCVCandle.is_closed.is_(True),
                OHLCVCandle.open_time >= warmup_start - TF_DELTA[tf],
                OHLCVCandle.open_time <= end_date,
            )
            .all()
        )
        return {r[0]: r[1] for r in rows}


    return {"candles": candles, "ind_1h_map": ind_map, "ind_1d_list": ind_1d,
            "ind_4h_list": ind_4h, "close_1d": _closes("1d"), "close_4h": _closes("4h")}


def replay_stages(symbol: str, strategy_version: int, start_date: datetime, end_date: datetime,
                  probe) -> int:
    """Replay the strategy over stored data calling probe(...) on every decision bar (see
    _simulate_bars). No backtest row is written. Returns the number of 1h bars replayed."""
    start_date, end_date = _as_utc(start_date), _as_utc(end_date)
    db = SessionLocal()
    try:
        config = db.query(StrategyConfig).filter_by(version=strategy_version).one()
        series = _load_series(db, symbol, start_date, end_date)
        _simulate_bars(config=config, bt_start=start_date, probe=probe, **series)
        return len(series["candles"])
    finally:
        db.close()


def _price_paths(db, bt, symbol: str, config, paths, candles) -> tuple[dict, dict]:
    """Price `paths` under NO_COSTS + every cost scenario; persist BACKTEST cost records."""
    stats = CandleStats(candles, "1h", IMPACT_LOOKBACK_BARS)
    shorts = [p for p in paths if p.direction == "SHORT"]
    funding = (load_funding_series(db, symbol, min(p.entry_time for p in shorts),
                                   max(p.exit_time for p in shorts)) if shorts else None)
    kw = dict(initial_equity=config.paper_equity, risk_pct=config.risk_per_trade_pct,
              symbol=symbol, stats=stats, funding=funding,
              max_position_pct=getattr(config, "max_position_pct", None))
    scenarios = backtest_scenarios(db, symbol)
    results = {NO_COSTS: apply_costs(paths, no_cost_scenario(), **kw)}
    for sc in scenarios:
        results[sc.name] = apply_costs(paths, sc, **kw)
        for t in results[sc.name]["trades"]:
            for leg_name, leg in (("ENTRY", t["entry_leg"]), ("EXIT", t["exit_leg"])):
                when = t["path"].entry_time if leg_name == "ENTRY" else t["path"].exit_time
                record_leg(db, leg, context="BACKTEST", priced_at=when, ref_type="backtest_run",
                           ref_id=f"{bt.id}:{sc.name}:{t['index']}", leg_name=leg_name)
    primary_sc = next(sc for sc in scenarios if sc.name == PRIMARY_SCENARIO)
    report = {
        "engine": "app.costs v1 (book=None: reference price as mid, fallback spread/slippage "
                  "ASSUMED, sqrt impact ESTIMATED on 1h closed candles, fees from fee_schedules)",
        "primary_scenario": PRIMARY_SCENARIO,
        "initial_equity": float(config.paper_equity),
        "risk_per_trade_pct": float(config.risk_per_trade_pct),
        "max_position_pct": (float(config.max_position_pct)
                             if getattr(config, "max_position_pct", None) is not None else None),
        "allow_short": bool(getattr(config, "allow_short", False)),
        "intrabar_assumption": "SL_FIRST; gaps through a level fill at the bar open",
        "exit_order_type": "MARKET (taker) for SL, TP and end of data",
        "short_model": ("SHORT = 1x USD-M perpetual: perp fee schedule; funding from stored "
                        "public funding history, settled when entry < funding_time <= exit, "
                        "mark price from the event (or last 1h spot close if missing, ASSUMED); "
                        "prices are spot references (perp basis not modelled); "
                        "net = gross - costs + funding"),
        "funding_events_loaded": len(funding) if funding is not None else 0,
        "scenarios": {
            name: {"metrics": r["metrics"],
                   "assumptions": next((sc.refs for sc in scenarios if sc.name == name), None),
                   "trade_net_pnl": [round(float(t["net_pnl"]), 6) for t in r["trades"]],
                   "trade_r": [round(float(t["r_multiple"]), 6) for t in r["trades"]],
                   "trade_entry_time": [t["path"].entry_time.isoformat() for t in r["trades"]]}
            for name, r in results.items()
        },
        "sensitivity": sensitivity(paths, primary_sc, **kw),
        "trades": trade_log(results[PRIMARY_SCENARIO]),
    }
    return report, results[PRIMARY_SCENARIO]


def _simulate_bars(
    candles: list,
    ind_1h_map: dict,
    ind_1d_list: list,
    ind_4h_list: list,
    config: StrategyConfig,
    bt_start: datetime,
    close_1d: dict | None = None,
    close_4h: dict | None = None,
    probe=None,
) -> list[TradePath]:
    """
    Bar-by-bar signal replay producing cost-free trade paths (see app/costs/backtest.py).

    The decision for each 1H bar is taken at its close, using only the 1D/4H bars whose
    close time is <= that moment. Entries are at the decision bar's close; exits are checked
    from the next bar on. One position at a time. SHORT only if config.allow_short (Spot is
    LONG-only by owner decision), exactly as live signals become NOT_ACTIONABLE.

    probe(decision_time, stage, direction, close), if given, is called for EVERY decision bar
    (also while a position is open) with the furthest stage reached: "NONE", "TREND",
    "PULLBACK" or "SIGNAL" (an actionable proposal). It never changes the simulated trades;
    it feeds the baseline-free edge study (app.learning.edge_study).
    """
    from app.strategy.trend_detector import detect_trend_1d, detect_pullback_4h, confirm_entry_1h
    from app.strategy.signal_scorer import score_signal, ScoreWeights, ScoreThresholds

    paths: list[TradePath] = []
    open_trade = None
    last_exit_time = None
    allow_short = bool(getattr(config, "allow_short", False))

    weights = ScoreWeights(
        trend=config.weight_trend, pullback=config.weight_pullback,
        momentum=config.weight_momentum, volume=config.weight_volume,
        rr=config.weight_rr,
    )
    thresholds = ScoreThresholds(
        reject_below=config.reject_below, watchlist_below=config.watchlist_below,
        strong_above=config.strong_above,
    )

    close_1d = close_1d or {}
    close_4h = close_4h or {}
    opens_1d = [i.open_time for i in ind_1d_list]
    opens_4h = [i.open_time for i in ind_4h_list]

    def _latest_closed(lst, opens, tf, decision_time):
        """Latest higher-timeframe bar that had CLOSED by decision_time."""
        cutoff = decision_time - TF_DELTA[tf]  # bar closed iff open_time + tf <= decision_time
        idx = bisect.bisect_right(opens, cutoff) - 1
        return lst[idx] if idx >= 0 else None

    for candle in candles:
        if candle.open_time < bt_start:
            continue  # Warmup period

        # Check open trade against this candle
        if open_trade:
            bar_close = candle.open_time + TF_DELTA["1h"]
            hit = _check_bt_exit(open_trade, candle)
            if hit:
                paths.append(_close_path(open_trade, candle.open_time, *hit))
                open_trade = None
                last_exit_time = candle.open_time
            elif time_exit_due(config, open_trade["entry_time"], bar_close):
                # time stop (shared rule): market exit at this bar's close
                paths.append(_close_path(open_trade, bar_close, candle.close, "TIME"))
                open_trade = None
                last_exit_time = bar_close
            else:
                open_trade["marks"].append((bar_close, candle.close))

        # Only generate signals when no position is open (a probe still observes every bar)
        if open_trade and probe is None:
            continue

        # Get indicators at this point (no look-ahead)
        decision_time = candle.open_time + TF_DELTA["1h"]
        blocked = in_cooldown(config, last_exit_time, decision_time)
        if blocked and probe is None:
            continue
        ind_1h = ind_1h_map.get(candle.open_time)
        latest_1d = _latest_closed(ind_1d_list, opens_1d, "1d", decision_time)
        latest_4h = _latest_closed(ind_4h_list, opens_4h, "4h", decision_time)

        if not all([ind_1h, latest_1d, latest_4h]):
            continue
        c1d = close_1d.get(latest_1d.open_time)
        c4h = close_4h.get(latest_4h.open_time)
        if c1d is None or c4h is None:
            continue
        # Same warm-up rule as live: skip bars whose indicators are not complete
        if any(v is None for v in (
            latest_1d.ema_20, latest_1d.ema_50, latest_1d.ema_200, latest_1d.rsi_14,
            latest_4h.ema_20, latest_4h.ema_50, latest_4h.rsi_14, latest_4h.atr_14,
            ind_1h.macd_histogram, ind_1h.rsi_14, ind_1h.atr_14, ind_1h.volume_ratio,
        )):
            continue

        # Build indicator dicts (each timeframe uses its own closed bar's close)
        d1 = {
            "close": c1d, "ema_20": latest_1d.ema_20,
            "ema_50": latest_1d.ema_50, "ema_200": latest_1d.ema_200,
            "rsi_14": latest_1d.rsi_14,
        }
        h4 = {
            "close": c4h, "ema_20": latest_4h.ema_20,
            "ema_50": latest_4h.ema_50, "ema_200": latest_4h.ema_200,
            "rsi_14": latest_4h.rsi_14, "atr_14": latest_4h.atr_14,
            "volume_ratio": latest_4h.volume_ratio,
        }
        h1 = {
            "close": candle.close, "macd_histogram": ind_1h.macd_histogram,
            "macd_line": ind_1h.macd_line, "macd_signal": ind_1h.macd_signal,
            "rsi_14": ind_1h.rsi_14, "volume_ratio": ind_1h.volume_ratio,
            "atr_14": ind_1h.atr_14,
        }

        # Strategy logic
        trend = detect_trend_1d(d1)
        if trend.direction == "NEUTRAL":
            if probe:
                probe(decision_time, "NONE", None, candle.close)
            continue
        trend_dir = "LONG" if trend.direction == "UP" else "SHORT"

        pullback = detect_pullback_4h(h4, trend)
        if not pullback.is_pullback:
            if probe:
                probe(decision_time, "TREND", trend_dir, candle.close)
            continue

        entry_conf = confirm_entry_1h(h1, trend)

        def _stop_at_pullback():
            if probe:
                probe(decision_time, "PULLBACK", trend_dir, candle.close)

        direction = "LONG" if trend.direction == "UP" else "SHORT"
        if direction == "SHORT" and not allow_short:
            _stop_at_pullback()
            continue
        if not volume_ok(config, ind_1h.volume_ratio):
            _stop_at_pullback()
            continue
        # Trade plan (shared rule: app.strategy.rules, same as live signal generation)
        stop_dist = stop_distance(config, ind_1h.atr_14, latest_4h.atr_14)
        if stop_dist is None:
            _stop_at_pullback()
            continue
        entry = candle.close
        if direction == "LONG":
            sl = entry - stop_dist
            tp = entry + stop_dist * config.min_reward_risk_ratio
        else:
            sl = entry + stop_dist
            tp = entry - stop_dist * config.min_reward_risk_ratio

        if sl <= 0 or tp <= 0:
            _stop_at_pullback()
            continue

        risk_per_unit = abs(entry - sl)
        planned_rr = abs(tp - entry) / risk_per_unit if risk_per_unit > 0 else 0

        sig_score = score_signal(trend, pullback, entry_conf, planned_rr,
                                  ind_1h.volume_ratio, weights, thresholds)

        if sig_score.status not in ("TRADE_PROPOSAL", "STRONG_PROPOSAL"):
            _stop_at_pullback()
            continue
        if probe:
            probe(decision_time, "SIGNAL", direction, candle.close)
        if open_trade or blocked:
            continue

        open_trade = {
            "direction": direction, "entry": entry, "sl": sl, "tp": tp,
            "entry_time": decision_time, "marks": [],
        }

    # Close any remaining open trade at the last candle's close
    if open_trade and candles:
        last = candles[-1]
        if open_trade["marks"] and open_trade["marks"][-1][0] == last.open_time + TF_DELTA["1h"]:
            open_trade["marks"].pop()  # the exit itself replaces the last mark
        paths.append(_close_path(open_trade, last.open_time + TF_DELTA["1h"], last.close, "END_OF_DATA"))

    return paths


def _close_path(trade: dict, exit_time, exit_ref, reason: str) -> TradePath:
    d = lambda x: Decimal(repr(float(x)))  # noqa: E731
    return TradePath(
        direction=trade["direction"], entry_time=trade["entry_time"], entry_ref=d(trade["entry"]),
        stop=d(trade["sl"]), target=d(trade["tp"]), exit_time=exit_time, exit_ref=d(exit_ref),
        exit_reason=reason, marks=tuple(trade["marks"]),
    )


def _check_bt_exit(trade: dict, candle) -> tuple | None:
    """Exit reference price for this bar, or None (rule shared with paper trading)."""
    return exit_hit(trade["direction"], trade["sl"], trade["tp"],
                    candle.open, candle.high, candle.low)


def run_walk_forward(
    symbol: str,
    strategy_version: int,
    total_start: datetime,
    total_end: datetime,
    train_months: int = 3,
    test_months: int = 1,
) -> dict:
    """
    Rolling walk-forward: contiguous, non-overlapping out-of-sample test windows, each
    preceded by its own in-sample window.

    The strategy has no fitted parameters (config version is fixed and is never tuned
    here), so the in-sample run is a reference only; the evidence is the pooled
    out-of-sample result. Pooled profit factor is computed from the pooled OOS trades, not
    by averaging per-window PFs. Each window starts from config.paper_equity.
    """
    total_start = _as_utc(total_start)
    total_end = _as_utc(total_end)
    train_len = timedelta(days=train_months * 30)
    test_len = timedelta(days=test_months * 30)
    db = SessionLocal()
    try:
        bt = BacktestRun(
            strategy_version=strategy_version,
            symbol=symbol.upper(),
            status="RUNNING",
            start_date=total_start,
            end_date=total_end,
            data_split="WALK_FORWARD",
            intrabar_assumption="SL_FIRST",
            cost_scenario=PRIMARY_SCENARIO,
        )
        db.add(bt)
        db.commit()
        db.refresh(bt)

        windows = []
        test_start = total_start + train_len
        window_idx = 0
        while test_start + test_len <= total_end:
            train_start, test_end = test_start - train_len, test_start + test_len
            train_result = run_backtest(symbol, strategy_version, train_start, test_start, "IN_SAMPLE")
            test_result = run_backtest(symbol, strategy_version, test_start, test_end, "OUT_OF_SAMPLE")
            for r in (train_result, test_result):
                if "error" in r:
                    raise RuntimeError(f"window {window_idx}: {r['error']}")

            db.add(WalkForwardWindow(
                backtest_id=bt.id, window_index=window_idx,
                train_start=train_start, train_end=test_start,
                test_start=test_start, test_end=test_end,
                train_trades=train_result.get("total_trades", 0),
                test_trades=test_result.get("total_trades", 0),
                train_pf=train_result.get("profit_factor"),
                test_pf=test_result.get("profit_factor"),
                train_expectancy=train_result.get("expectancy_r"),
                test_expectancy=test_result.get("expectancy_r"),
            ))
            windows.append({"window": window_idx, "train": train_result, "test": test_result})
            test_start = test_end  # roll by the test length -> OOS windows tile the period
            window_idx += 1

        if not windows:
            raise RuntimeError("period too short for one train+test window")

        pooled = _pool_oos([w["test"] for w in windows])
        p = pooled["scenarios"][PRIMARY_SCENARIO]
        bt.total_trades = p["total_trades"]
        bt.win_count = p["win_count"]
        bt.loss_count = p["loss_count"]
        bt.win_rate = p["win_rate_pct"] or 0
        bt.net_pnl = p["net_pnl"]
        bt.gross_pnl = p["gross_pnl"]
        bt.total_costs = p["total_cost"]
        bt.total_fees = p["fees"]
        bt.profit_factor = p["profit_factor"]
        bt.expectancy_r = p["expectancy_r"] or 0
        bt.max_drawdown_pct = p["max_window_drawdown_pct"]
        pooled["window_ids"] = [{"window": w["window"], "train_backtest_id": w["train"]["backtest_id"],
                                 "test_backtest_id": w["test"]["backtest_id"]} for w in windows]
        bt.cost_report = pooled
        bt.status = "COMPLETED"
        bt.completed_at = datetime.now(timezone.utc)
        db.commit()

        return {
            "backtest_id": bt.id,
            "status": "COMPLETED",
            "windows": len(windows),
            "total_test_trades": p["total_trades"],
            "total_test_pnl": p["net_pnl"],
            "pooled_test_profit_factor": p["profit_factor"],
            # kept for API compatibility; now the pooled PF, not an average of window PFs
            "avg_test_profit_factor": p["profit_factor"],
            "oos": pooled,
        }

    except Exception as e:
        logger.error("Walk-forward failed", error=str(e))
        db.rollback()
        if "bt" in locals() and bt.id:
            bt.status = "FAILED"
            bt.error_message = str(e)[:500]
            bt.completed_at = datetime.now(timezone.utc)
            db.commit()
        return {"error": str(e)}
    finally:
        db.close()


_SUM_KEYS = ("total_trades", "win_count", "loss_count", "gross_pnl", "fees", "spread_cost",
             "slippage_cost", "market_impact_estimate", "total_cost", "funding_pnl",
             "short_trades", "funding_incomplete_trades", "net_pnl")


def _pool_oos(test_results: list[dict]) -> dict:
    """Pool out-of-sample windows per scenario (sums; PF/expectancy from pooled trades)."""
    out = {}
    names = test_results[0]["cost_report"]["scenarios"].keys()
    for name in names:
        ms = [r["cost_report"]["scenarios"][name]["metrics"] for r in test_results]
        agg = {k: round(sum(m.get(k) or 0 for m in ms), 6) for k in _SUM_KEYS}
        agg["max_window_drawdown_pct"] = max((m["max_drawdown_pct"] or 0) for m in ms)
        agg["win_rate_pct"] = (round(agg["win_count"] / agg["total_trades"] * 100, 2)
                               if agg["total_trades"] else None)
        agg["expectancy_quote"] = (round(agg["net_pnl"] / agg["total_trades"], 6)
                                   if agg["total_trades"] else None)
        # PF and R-expectancy from the pooled per-trade values, never from window averages
        nets = [x for r in test_results for x in r["cost_report"]["scenarios"][name]["trade_net_pnl"]]
        rs = [x for r in test_results for x in r["cost_report"]["scenarios"][name]["trade_r"]]
        gp = sum(x for x in nets if x > 0)
        gl = -sum(x for x in nets if x <= 0)
        agg["profit_factor"] = round(gp / gl, 4) if gl > 0 else None
        agg["expectancy_r"] = round(sum(rs) / len(rs), 4) if rs else None
        out[name] = agg
    return {
        "method": "rolling walk-forward; OOS windows contiguous and non-overlapping; "
                  "no parameters fitted (fixed strategy version); each window starts at "
                  "initial equity",
        "windows": len(test_results),
        "scenarios": out,
    }
