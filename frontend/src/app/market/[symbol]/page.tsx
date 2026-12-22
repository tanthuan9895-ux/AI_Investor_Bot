"use client";

import { useParams } from "next/navigation";
import { MarketView } from "@/features/market/components/market-view";
import { normalizeSymbol } from "@/features/market/lib/explain";

/** Thị trường for one coin (/market/BTCUSDT); unknown symbols fall back to BTC. */
export default function MarketSymbolPage() {
  const params = useParams<{ symbol: string }>();
  return (
    <MarketView
      initialSymbol={normalizeSymbol(params.symbol)}
      // keep the address bar on the chosen coin without a new navigation
      onSymbolChange={(s) => window.history.replaceState(null, "", `/market/${s}`)}
    />
  );
}
