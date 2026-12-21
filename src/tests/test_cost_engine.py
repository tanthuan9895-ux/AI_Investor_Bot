"""Cost engine (pure): hand-computed fixtures, provenance, no double counting, identities."""

import random
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D

import pytest

from app.costs import engine as E

T0 = datetime(2026, 12, 21, 12, tzinfo=timezone.utc)

# mid 100, best bid 99 / best ask 101
BOOK = E.OrderBook.from_levels(
    bids=[("99", "1"), ("98", "2")],
    asks=[("101", "1"), ("102", "2"), ("103", "5")],
    observed_at=T0, snapshot_id=7,
)
# later book, mid 110
EXIT_BOOK = E.OrderBook.from_levels(bids=[("109", "1"), ("108", "5")], asks=[("111", "1")],
                                    observed_at=T0, snapshot_id=8)
FEES = E.FeeTerms(maker_rate=D("0.001"), taker_rate=D("0.001"), bnb_discount_rate=D("0.25"),
                  confirmed=True, schedule_id=1)
NORMAL = E.Assumptions(scenario="NORMAL", assumption_set_id=2)


def leg(**kw):
    args = dict(symbol="BTCUSDT", side="BUY", quantity="2", fees=FEES, assumptions=NORMAL,
                book=BOOK, now=T0)
    args.update(kw)
    return E.price_leg(**args)


def test_market_buy_decomposition_hand_computed():
    c = leg()
    assert (c.mid, c.touch, c.vwap) == (D(100), D(101), D("101.5"))
    assert c.spread_quote == D(2)      # (101 - 100) * 2
    assert c.slippage_quote == D(1)    # (101.5 - 101) * 2
    assert c.impact_quote == 0 and c.provenance["impact"] == E.NOT_APPLIED
    assert c.simulated_price == D("101.5")
    assert c.notional == D(203)
    assert c.fee_quote == D("0.203")   # 0.1 % taker
    assert (c.fee_asset, c.fee_amount_asset) == ("BTC", D("0.002"))  # charged in received base
    assert c.total_cost_quote == D("3.203")
    assert c.provenance == {"fee": E.CONFIGURED, "mid": E.OBSERVED, "spread": E.DERIVED,
                            "slippage": E.DERIVED, "impact": E.NOT_APPLIED}
    assert c.warnings == []
    assert c.refs["snapshot_id"] == 7 and c.refs["fee_schedule_id"] == 1


def test_market_sell_and_round_trip_identity():
    entry = leg()
    exit_ = leg(side="SELL", book=EXIT_BOOK)
    assert exit_.vwap == D("108.5") and exit_.spread_quote == D(2) and exit_.slippage_quote == D(1)
    assert (exit_.fee_asset, exit_.fee_quote) == ("USDT", D("0.217"))

    rt = E.round_trip(entry, exit_)
    assert rt.gross_pnl == D(20)                       # (110 - 100) * 2 at mid
    assert rt.total_costs == D("6.42")                 # fees .42 + spread 4 + slippage 2
    assert rt.net_pnl == D("13.58")
    # identity: net == (P_exit - P_entry) * Q - fees
    assert rt.net_pnl == (exit_.simulated_price - entry.simulated_price) * 2 - rt.fees
    assert rt.net_return_pct == D("13.58") / D(203) * 100


def test_conservative_multipliers_widen_spread_and_slippage():
    cons = E.Assumptions(scenario="CONSERVATIVE", spread_multiplier=D("1.5"),
                         slippage_multiplier=D("1.5"))
    c = leg(assumptions=cons)
    assert (c.spread_quote, c.slippage_quote) == (D(3), D("1.5"))
    assert c.simulated_price == D("102.25")


def test_impact_counts_only_what_the_book_walk_does_not_explain():
    stats = E.MarketStats(timeframe="1h", sigma_bar=D("0.02"), avg_quote_volume_bar=D(1000), bars=20)
    a = E.Assumptions(scenario="NORMAL", impact_k=D(1))
    c = leg(assumptions=a, stats=stats)
    model = D("0.02") * (D(200) / D(1000)).sqrt() * D(200)   # k*sigma*sqrt(N/V)*N, N = 2*mid
    assert c.impact_model_quote == model
    assert c.impact_quote == model - c.slippage_quote        # no double counting
    assert c.provenance["impact"] == E.ESTIMATED
    assert c.simulated_price == D(100) + (c.spread_quote + c.slippage_quote + c.impact_quote) / 2

    small = E.MarketStats(timeframe="1d", sigma_bar=D("0.001"), avg_quote_volume_bar=D(10**9))
    c2 = leg(assumptions=a, stats=small)
    assert c2.impact_quote == 0  # model below observed slippage -> nothing extra


def test_impact_without_volume_data_is_reported_not_invented():
    c = leg(assumptions=E.Assumptions(scenario="NORMAL", impact_k=D("0.5")), stats=None)
    assert c.impact_quote == 0
    assert c.provenance["impact"] == E.UNAVAILABLE
    assert E.NO_VOLUME_DATA in c.warnings


def test_insufficient_depth_reports_partial_fill():
    c = leg(quantity="10")
    assert (c.filled_qty, c.unfilled_qty) == (D(8), D(2))
    assert E.INSUFFICIENT_DEPTH in c.warnings
    assert c.notional == c.simulated_price * 8


def test_marketable_limit_is_capped_at_limit_price():
    c = leg(order_type="LIMIT", limit_price="101.5")
    assert c.liquidity == "TAKER"
    assert (c.filled_qty, c.unfilled_qty, c.vwap) == (D(1), D(1), D(101))
    assert E.LIMIT_NOT_REACHED in c.warnings


def test_passive_limit_is_maker_and_flags_assumed_fill():
    c = leg(order_type="LIMIT", limit_price="99.5")
    assert c.liquidity == "MAKER"
    assert c.simulated_price == D("99.5")
    assert c.spread_quote == D(-1)  # bought 0.5 below mid on 2 units: price improvement
    assert c.slippage_quote == c.impact_quote == 0
    assert E.ASSUMED_FULL_FILL in c.warnings


def test_no_order_book_uses_labelled_fallback():
    c = leg(book=None, reference_mid="100")
    assert c.touch == D("100.01")                          # 1 bps half spread
    assert c.slippage_quote == D("0.04")                   # 2 bps * 100 * 2
    assert c.provenance["mid"] == c.provenance["spread"] == c.provenance["slippage"] == E.ASSUMED
    assert E.NO_ORDER_BOOK in c.warnings
    with pytest.raises(ValueError):
        leg(book=None)


def test_stale_snapshot_warning():
    c = leg(now=T0 + timedelta(seconds=601))
    assert E.STALE_SNAPSHOT in c.warnings


def test_bnb_fee_discount_and_asset():
    a = E.Assumptions(scenario="OPTIMISTIC", pay_fees_in_bnb=True)
    c = leg(assumptions=a, bnb_price="500")
    assert c.fee_rate == D("0.00075")
    assert c.fee_asset == "BNB"
    assert c.fee_amount_asset == c.fee_quote / 500
    assert leg(assumptions=a).fee_amount_asset is None  # no BNB price -> not guessed


def test_unconfirmed_fee_schedule_is_flagged():
    c = leg(fees=E.FeeTerms(maker_rate=D("0.001"), taker_rate=D("0.001"), confirmed=False))
    assert E.FEE_SCHEDULE_UNCONFIRMED in c.warnings


@pytest.mark.parametrize("bad", [
    dict(side="HOLD"), dict(quantity="0"), dict(order_type="STOP"), dict(order_type="LIMIT"),
])
def test_invalid_inputs(bad):
    with pytest.raises(ValueError):
        leg(**bad)


def test_round_trip_requires_matching_fills():
    with pytest.raises(ValueError):
        E.round_trip(leg(), leg(side="SELL", quantity="1", book=EXIT_BOOK))
    with pytest.raises(ValueError):
        E.round_trip(leg(), leg())


def test_short_round_trip():
    rt = E.round_trip(leg(side="SELL", book=EXIT_BOOK), leg(side="BUY"))
    assert rt.direction == "SHORT" and rt.gross_pnl == D(20)


def test_random_books_invariants():
    """For crossing orders: costs >= 0, price worse than mid, identity holds."""
    rng = random.Random(42)
    for _ in range(300):
        mid = D(rng.randint(1000, 100000)) / 10
        half = mid * D(rng.randint(1, 50)) / BPS_
        bids = [(mid - half - D(i) * mid / 10000, D(rng.randint(1, 50)) / 10) for i in range(20)]
        asks = [(mid + half + D(i) * mid / 10000, D(rng.randint(1, 50)) / 10) for i in range(20)]
        book = E.OrderBook.from_levels(bids, asks, observed_at=T0)
        stats = E.MarketStats("4h", D(rng.randint(1, 50)) / 1000, D(rng.randint(10**4, 10**7)))
        a = E.Assumptions("X", impact_k=D(rng.randint(0, 20)) / 10,
                          spread_multiplier=D(rng.randint(10, 20)) / 10,
                          slippage_multiplier=D(rng.randint(10, 20)) / 10)
        qty = D(rng.randint(1, 300)) / 10
        buy = E.price_leg(symbol="ETHUSDT", side="BUY", quantity=qty, fees=FEES, assumptions=a,
                          book=book, stats=stats, now=T0)
        sell = E.price_leg(symbol="ETHUSDT", side="SELL", quantity=buy.filled_qty, fees=FEES,
                           assumptions=a, book=book, stats=stats, now=T0)
        for c in (buy, sell):
            assert c.spread_quote >= 0 and c.slippage_quote >= 0 and c.impact_quote >= 0
            assert c.fee_quote >= 0
        assert buy.simulated_price >= book.mid >= sell.simulated_price
        rt = E.round_trip(buy, sell)
        lhs = rt.net_pnl
        rhs = (sell.simulated_price - buy.simulated_price) * rt.quantity - rt.fees
        assert abs(lhs - rhs) < D("1e-15")
        assert rt.gross_pnl == 0  # same book -> no market move; loss == costs
        assert rt.net_pnl == -rt.total_costs


BPS_ = D(10000)


def test_single_level_fill_has_exactly_zero_slippage_and_no_negative_zero():
    book = E.OrderBook.from_levels(bids=[("45563.14", "5")], asks=[("45563.15", "5")])
    c = E.price_leg(symbol="BTCUSDT", side="BUY", quantity=D(1000) / book.mid, fees=FEES,
                    assumptions=NORMAL, book=book)
    assert c.vwap == D("45563.15") and c.slippage_quote == 0
    assert c.to_dict()["slippage_quote"] == "0"


def test_fmt_is_plain_fixed_point():
    assert E.fmt(D("0E-8")) == "0" and E.fmt(D("-1E-24")) == "0"
    assert E.fmt(D("1.2300E+3")) == "1230" and E.fmt(None) is None
