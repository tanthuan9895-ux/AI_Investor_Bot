"use client";

import type { SymbolId, TimeframeId } from "@/types";
import { SYMBOLS, TIMEFRAMES } from "../lib/explain";

interface MarketControlsProps {
  symbol: SymbolId;
  timeframe: TimeframeId;
  onSymbolChange: (symbol: SymbolId) => void;
  onTimeframeChange: (timeframe: TimeframeId) => void;
}

/** Coin and timeframe pickers as v2 segmented pills. */
export function MarketControls({ symbol, timeframe, onSymbolChange, onTimeframeChange }: MarketControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="fx-seg" role="tablist" aria-label="Chọn coin">
        {SYMBOLS.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={symbol === s.id} data-active={symbol === s.id}
            onClick={() => onSymbolChange(s.id)} title={s.name}>
            {s.base}
          </button>
        ))}
      </div>
      <div className="fx-seg sm" role="tablist" aria-label="Khung thời gian">
        {TIMEFRAMES.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={timeframe === t.id} data-active={timeframe === t.id}
            onClick={() => onTimeframeChange(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}
