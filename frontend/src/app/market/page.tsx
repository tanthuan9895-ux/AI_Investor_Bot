"use client";

import { MarketView } from "@/features/market/components/market-view";

/** Thị trường: candlestick chart and plain-language indicator reading per coin and timeframe. */
export default function MarketPage() {
  return <MarketView initialSymbol="BTCUSDT" />;
}
