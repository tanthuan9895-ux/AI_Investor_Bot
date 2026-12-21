"""
Historical backtesting engine.

Rules:
- Realistic costs (fees + slippage applied)
- Conservative intrabar assumption: SL hit first if ambiguous
- No look-ahead bias: strategy sees only data up to current bar
- Chronological train/test split for out-of-sample validation
- Walk-forward testing with rolling windows
"""

import bisect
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

from app.metrics import profit_factor

logger = structlog.get_logger()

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

        # Create backtest record
        bt = BacktestRun(
            strategy_version=strategy_version,
            symbol=symbol.upper(),
            status="RUNNING",
            start_date=start_date,
            end_date=end_date,
            data_split=data_split,
            fee_model=f"maker={config.maker_fee_pct}%,taker={config.taker_fee_pct}%",
            slippage_model=f"slippage={config.slippage_pct}%",
            intrabar_assumption="SL_FIRST",
        )
        db.add(bt)
        db.commit()
        db.refresh(bt)

        try:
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

            if len(candles) < MIN_WARMUP_BARS:
                bt.status = "FAILED"
                bt.error_message = f"Insufficient candles: {len(candles)} < {MIN_WARMUP_BARS}"
                db.commit()
                return {"error": bt.error_message, "backtest_id": bt.id}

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

            # Simulate bar-by-bar
            results = _simulate_bars(
                candles=candles,
                ind_1h_map=ind_map,
                ind_1d_list=ind_1d,
                ind_4h_list=ind_4h,
                config=config,
                bt_start=start_date,
                close_1d=_closes("1d"),
                close_4h=_closes("4h"),
            )

            # Update backtest record
            bt.total_trades = results["total_trades"]
            bt.win_count = results["win_count"]
            bt.loss_count = results["loss_count"]
            bt.win_rate = results["win_rate"]
            bt.profit_factor = results["profit_factor"]
            bt.expectancy_r = results["expectancy_r"]
            bt.net_pnl = results["net_pnl"]
            bt.max_drawdown_pct = results["max_drawdown_pct"]
            bt.total_fees = results["total_fees"]
            bt.status = "COMPLETED"
            bt.completed_at = datetime.now(timezone.utc)
            bt.details = str(results.get("trades_summary", ""))
            db.commit()

            logger.info("Backtest completed", backtest_id=bt.id, **{
                k: v for k, v in results.items() if k != "trades_summary"
            })

            return {
                "backtest_id": bt.id,
                "status": "COMPLETED",
                **{k: v for k, v in results.items() if k != "trades_summary"},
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


def _simulate_bars(
    candles: list,
    ind_1h_map: dict,
    ind_1d_list: list,
    ind_4h_list: list,
    config: StrategyConfig,
    bt_start: datetime,
    close_1d: dict | None = None,
    close_4h: dict | None = None,
) -> dict:
    """
    Bar-by-bar simulation. The decision for each 1H bar is taken at its close, using
    only the 1D/4H bars whose close time is <= that moment.
    """
    from app.strategy.trend_detector import detect_trend_1d, detect_pullback_4h, confirm_entry_1h
    from app.strategy.signal_scorer import score_signal, ScoreWeights, ScoreThresholds

    trades = []
    open_trade = None
    equity = config.paper_equity
    peak_equity = equity
    max_dd = 0.0
    total_fees = 0.0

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
            exit_result = _check_bt_exit(open_trade, candle, config)
            if exit_result:
                equity += exit_result["net_pnl"]
                total_fees += exit_result["total_fees"]
                peak_equity = max(peak_equity, equity)
                dd = ((peak_equity - equity) / peak_equity * 100) if peak_equity > 0 else 0
                max_dd = max(max_dd, dd)
                trades.append(exit_result)
                open_trade = None

        # Only generate signals when no position is open
        if open_trade:
            continue

        # Get indicators at this point (no look-ahead)
        decision_time = candle.open_time + TF_DELTA["1h"]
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
            continue

        pullback = detect_pullback_4h(h4, trend)
        if not pullback.is_pullback:
            continue

        entry_conf = confirm_entry_1h(h1, trend)

        direction = "LONG" if trend.direction == "UP" else "SHORT"
        atr = ind_1h.atr_14 or latest_4h.atr_14 or 0
        if atr <= 0:
            continue

        # Trade plan
        stop_dist = atr * 1.5
        if direction == "LONG":
            entry = candle.close
            sl = entry - stop_dist
            tp = entry + stop_dist * config.min_reward_risk_ratio
        else:
            entry = candle.close
            sl = entry + stop_dist
            tp = entry - stop_dist * config.min_reward_risk_ratio

        if sl <= 0 or tp <= 0:
            continue

        risk_per_unit = abs(entry - sl)
        planned_rr = abs(tp - entry) / risk_per_unit if risk_per_unit > 0 else 0

        sig_score = score_signal(trend, pullback, entry_conf, planned_rr,
                                  ind_1h.volume_ratio, weights, thresholds)

        if sig_score.status not in ("TRADE_PROPOSAL", "STRONG_PROPOSAL"):
            continue

        # Apply slippage
        slip = entry * (config.slippage_pct / 100)
        actual_entry = entry + slip if direction == "LONG" else entry - slip

        risk_usdt = equity * (config.risk_per_trade_pct / 100)
        qty = risk_usdt / risk_per_unit if risk_per_unit > 0 else 0
        entry_fee = qty * actual_entry * (config.taker_fee_pct / 100)
        total_fees += entry_fee

        open_trade = {
            "direction": direction,
            "entry": actual_entry,
            "sl": sl,
            "tp": tp,
            "qty": qty,
            "entry_fee": entry_fee,
            "entry_time": candle.open_time,
        }

    # Close any remaining open trade at last candle
    if open_trade and candles:
        last = candles[-1]
        exit_result = _force_close(open_trade, last.close, config)
        equity += exit_result["net_pnl"]
        total_fees += exit_result["total_fees"]
        trades.append(exit_result)

    # Calculate metrics
    wins = [t for t in trades if t["net_pnl"] > 0]
    losses = [t for t in trades if t["net_pnl"] <= 0]
    gross_profit = sum(t["net_pnl"] for t in wins) if wins else 0
    gross_loss = abs(sum(t["net_pnl"] for t in losses)) if losses else 0
    total = len(trades)

    return {
        "total_trades": total,
        "win_count": len(wins),
        "loss_count": len(losses),
        "win_rate": round(len(wins) / total * 100, 2) if total else 0,
        "profit_factor": profit_factor(gross_profit, gross_loss),
        "expectancy_r": round(sum(t.get("r_multiple", 0) for t in trades) / total, 4) if total else 0,
        "net_pnl": round(equity - config.paper_equity, 2),
        "max_drawdown_pct": round(max_dd, 4),
        "total_fees": round(total_fees, 2),
        "final_equity": round(equity, 2),
    }


def _check_bt_exit(trade: dict, candle, config: StrategyConfig) -> dict | None:
    """Check if SL or TP hit on this candle. Conservative: SL first if both."""
    sl_hit = tp_hit = False

    if trade["direction"] == "LONG":
        sl_hit = candle.low <= trade["sl"]
        tp_hit = candle.high >= trade["tp"]
    else:
        sl_hit = candle.high >= trade["sl"]
        tp_hit = candle.low <= trade["tp"]

    if not sl_hit and not tp_hit:
        return None

    if sl_hit:
        exit_price = trade["sl"]
        reason = "SL"
    else:
        exit_price = trade["tp"]
        reason = "TP"

    # Exit slippage + fee
    slip = exit_price * (config.slippage_pct / 100)
    if trade["direction"] == "LONG":
        actual_exit = exit_price - slip
    else:
        actual_exit = exit_price + slip

    exit_fee = trade["qty"] * actual_exit * (config.taker_fee_pct / 100)

    if trade["direction"] == "LONG":
        gross = (actual_exit - trade["entry"]) * trade["qty"]
    else:
        gross = (trade["entry"] - actual_exit) * trade["qty"]

    fees = trade["entry_fee"] + exit_fee
    net = gross - fees
    risk_per_unit = abs(trade["entry"] - trade["sl"])
    r_mult = net / (risk_per_unit * trade["qty"]) if risk_per_unit > 0 and trade["qty"] > 0 else 0

    return {
        "direction": trade["direction"],
        "entry": trade["entry"],
        "exit": actual_exit,
        "reason": reason,
        "net_pnl": round(net, 4),
        "total_fees": round(fees, 4),
        "r_multiple": round(r_mult, 4),
    }


def _force_close(trade: dict, price: float, config: StrategyConfig) -> dict:
    """Force close at a given price (end of backtest)."""
    slip = price * (config.slippage_pct / 100)
    if trade["direction"] == "LONG":
        actual_exit = price - slip
        gross = (actual_exit - trade["entry"]) * trade["qty"]
    else:
        actual_exit = price + slip
        gross = (trade["entry"] - actual_exit) * trade["qty"]

    exit_fee = trade["qty"] * actual_exit * (config.taker_fee_pct / 100)
    fees = trade["entry_fee"] + exit_fee
    net = gross - fees

    return {
        "direction": trade["direction"],
        "entry": trade["entry"],
        "exit": actual_exit,
        "reason": "END_OF_DATA",
        "net_pnl": round(net, 4),
        "total_fees": round(fees, 4),
        "r_multiple": 0,
    }


def run_walk_forward(
    symbol: str,
    strategy_version: int,
    total_start: datetime,
    total_end: datetime,
    train_months: int = 3,
    test_months: int = 1,
) -> dict:
    """
    Walk-forward test with rolling train/test windows.
    Preserves chronological order — no future data leakage.
    """
    total_start = _as_utc(total_start)
    total_end = _as_utc(total_end)
    db = SessionLocal()
    try:
        # Create parent backtest
        bt = BacktestRun(
            strategy_version=strategy_version,
            symbol=symbol.upper(),
            status="RUNNING",
            start_date=total_start,
            end_date=total_end,
            data_split="WALK_FORWARD",
            intrabar_assumption="SL_FIRST",
        )
        db.add(bt)
        db.commit()
        db.refresh(bt)

        windows = []
        window_start = total_start
        window_idx = 0

        while window_start + timedelta(days=(train_months + test_months) * 30) <= total_end:
            train_end = window_start + timedelta(days=train_months * 30)
            test_end = train_end + timedelta(days=test_months * 30)

            # Run train period
            train_result = run_backtest(
                symbol, strategy_version, window_start, train_end, "IN_SAMPLE"
            )
            # Run test period
            test_result = run_backtest(
                symbol, strategy_version, train_end, test_end, "OUT_OF_SAMPLE"
            )

            wf = WalkForwardWindow(
                backtest_id=bt.id,
                window_index=window_idx,
                train_start=window_start,
                train_end=train_end,
                test_start=train_end,
                test_end=test_end,
                train_trades=train_result.get("total_trades", 0),
                test_trades=test_result.get("total_trades", 0),
                train_pf=train_result.get("profit_factor"),
                test_pf=test_result.get("profit_factor"),
                train_expectancy=train_result.get("expectancy_r"),
                test_expectancy=test_result.get("expectancy_r"),
            )
            db.add(wf)
            windows.append({
                "window": window_idx,
                "train": train_result,
                "test": test_result,
            })

            window_start = train_end  # Roll forward
            window_idx += 1

        # Summarize
        test_trades = sum(w["test"].get("total_trades", 0) for w in windows)
        test_pnl = sum(w["test"].get("net_pnl", 0) for w in windows)
        # Windows with an undefined PF (no losses) or no trades are excluded from the
        # average; they are reported separately instead of silently biasing it.
        test_pfs = [w["test"]["profit_factor"] for w in windows
                    if w["test"].get("profit_factor") is not None]
        avg_test_pf = round(sum(test_pfs) / len(test_pfs), 4) if test_pfs else None

        bt.total_trades = test_trades
        bt.net_pnl = round(test_pnl, 2)
        bt.profit_factor = avg_test_pf
        bt.status = "COMPLETED"
        bt.completed_at = datetime.now(timezone.utc)
        db.commit()

        return {
            "backtest_id": bt.id,
            "status": "COMPLETED",
            "windows": len(windows),
            "total_test_trades": test_trades,
            "total_test_pnl": round(test_pnl, 2),
            "avg_test_profit_factor": avg_test_pf,
        }

    except Exception as e:
        logger.error("Walk-forward failed", error=str(e))
        db.rollback()
        if "bt" in locals() and bt.id:
            bt.status = "FAILED"
            bt.error_message = str(e)[:500]
            db.commit()
        return {"error": str(e)}
    finally:
        db.close()
