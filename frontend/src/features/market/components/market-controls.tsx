"use client";

import { cn } from "@/lib/utils";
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
        "glass-panel flex items-center gap-3 h-12 px-4",
        className
      )}
    >
      {/* Symbol selector */}
      <div className="flex items-center gap-1">
        {SYMBOLS.map((s) => (
          <button
            key={s.id}
            onClick={() => onSymbolChange(s.id)}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-[12px] font-medium transition-all duration-200",
              symbol === s.id
                ? "bg-[var(--accent-violet)] text-white shadow-[0_0_12px_var(--accent-violet-glow)]"
                : "text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-highlight)]"
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="w-px h-5 bg-[var(--border-subtle)]" />

      {/* Timeframe selector */}
      <div className="flex items-center gap-1">
        {TIMEFRAMES.map((t) => (
          <button
            key={t.id}
            onClick={() => onTimeframeChange(t.id)}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-[12px] font-medium transition-all duration-200",
              timeframe === t.id
                ? "bg-[var(--accent-violet)] text-white shadow-[0_0_12px_var(--accent-violet-glow)]"
                : "text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-highlight)]"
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
