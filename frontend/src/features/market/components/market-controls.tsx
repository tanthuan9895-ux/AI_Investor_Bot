"use client";

import { cn } from "cn";
import { DataFreshnessIndicator } from "@/components/common/data-freshness-indicator";
import type { SymbolId, TimeframeId, SymbolFreshness } from "@/types";

const SYMBOLS: { id: SymbolId; label: string }[] = [
  { id: "BTCUSDT", label: "BTC/USDT" },
  { id: "ETHUSDT", label: "ETH/USDT" },
  { id: "SOLUSDT", label: "SOL/USDT" },
  { id: "BNBUSDT", label: "BNB/USDT" },
];

const TIMEFRAMES: { id: TimeframeId; label: string }[] = [
  { id: "1d", label: "1D" },
  { id: "4h", label: "4H" },
  { id: "1h", label: "1H" },
];

interface MarketControlsProps {
  symbol: SymbolId;
  timeframe: TimeframeId;
  onSymbolChange: (symbol: SymbolId) => void;
  onTimeframeChange: (timeframe: TimeframeId) => void;
  freshness?: SymbolFreshness | null;
  className?: string;
}

export function MarketControls({
  symbol,
  timeframe,
  onSymbolChange,
  onTimeframeChange,
  freshness,
  className,
}: MarketControlsProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-center gap-4">
        {/* Symbol selector */}
        <div className="flex rounded-lg border border-border bg-muted/50 p-0.5">
          {SYMBOLS.map((s) => (
            <button
              key={s.id}
              onClick={() => onSymbolChange(s.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                symbol === s.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Timeframe selector */}
        <div className="flex rounded-lg border border-border bg-muted/50 p-0.5">
          {TIMEFRAMES.map((t) => (
            <button
              key={t.id}
              onClick={() => onTimeframeChange(t.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                timeframe === t.id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Freshness indicator */}
      {freshness && (
        <DataFreshnessIndicator
          isFresh={freshness.is_fresh}
          lastUpdate={freshness.latest_open_time}
          label="Data"
        />
      )}
    </div>
  );
}
