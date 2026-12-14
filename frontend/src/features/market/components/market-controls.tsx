"use client";

import { cn } from "cn";
import { DataFreshnessIndicator } from "@/components/common/data-freshness-indicator";
import type { SymbolId, TimeframeId, SymbolFreshness } from "@/types";

const SYMBOLS: { id: SymbolId; label: string }[] = [
  { id: "BTCUSDT", label: "BTC" },
  { id: "ETHUSDT", label: "ETH" },
  { id: "SOLUSDT", label: "SOL" },
  { id: "BNBUSDT", label: "BNB" },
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
        "flex items-center gap-3 h-9 rounded-md bg-surface border border-[var(--border)] px-2",
        className,
      )}
    >
      {/* Symbol selector */}
      <div className="flex items-center gap-0.5">
        {SYMBOLS.map((s) => (
          <button
            key={s.id}
            onClick={() => onSymbolChange(s.id)}
            className={cn(
              "rounded-sm px-2 py-1 text-metadata font-medium transition-colors",
              symbol === s.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-surface-elevated",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="w-px h-4 bg-[var(--border)]" />

      {/* Timeframe selector */}
      <div className="flex items-center gap-0.5">
        {TIMEFRAMES.map((t) => (
          <button
            key={t.id}
            onClick={() => onTimeframeChange(t.id)}
            className={cn(
              "rounded-sm px-2 py-1 text-metadata font-medium transition-colors",
              timeframe === t.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-surface-elevated",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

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
