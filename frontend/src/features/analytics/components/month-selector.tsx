"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { coinBase } from "@/lib/trading-labels";
import { useAvailableMonths } from "../hooks/use-analytics";
import { SelectPill } from "./select-pill";
import type { TimeframeFilter } from "@/types";

const S = ICON_STROKE;
const COINS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"];
const TIMEFRAME_OPTIONS: TimeframeFilter[] = ["1h", "4h", "1d"];
const ALL = "all";

interface MonthSelectorProps {
  year: number;
  month: number;
  symbol?: string;
  strategyVersion?: number;
  timeframe?: TimeframeFilter;
  onMonthChange: (year: number, month: number) => void;
  onSymbolChange?: (symbol: string | undefined) => void;
  onStrategyVersionChange?: (version: number | undefined) => void;
  onTimeframeChange?: (timeframe: TimeframeFilter | undefined) => void;
}

export const monthLabel = (year: number, month: number) => `Tháng ${month}/${year}`;

/** Current UTC month — the latest selectable month (future months have no data). */
export function currentUtcMonth(now: Date = new Date()): { year: number; month: number } {
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

/**
 * Month options: months with recorded activity plus the current UTC month, newest first.
 * Months after the current UTC month are never offered.
 */
export function buildMonthOptions(
  available: { year: number; month: number }[] | undefined,
  now: Date = new Date(),
): { year: number; month: number; label: string }[] {
  const cur = currentUtcMonth(now);
  const key = (m: { year: number; month: number }) => m.year * 12 + m.month;
  const seen = new Map<number, { year: number; month: number }>();
  for (const m of [...(available ?? []), cur]) {
    if (key(m) <= key(cur)) seen.set(key(m), { year: m.year, month: m.month });
  }
  return Array.from(seen.values())
    .sort((a, b) => key(b) - key(a))
    .map((m) => ({ ...m, label: monthLabel(m.year, m.month) }));
}

/** Month navigation plus coin, strategy version and signal timeframe filters (v2 pills). */
export function MonthSelector({
  year, month, symbol, strategyVersion, timeframe,
  onMonthChange, onSymbolChange, onStrategyVersionChange, onTimeframeChange,
}: MonthSelectorProps) {
  const { data: availableData } = useAvailableMonths();
  const monthOptions = useMemo(() => buildMonthOptions(availableData?.months), [availableData]);
  const versions = availableData?.strategy_versions ?? [];
  const timeframes = availableData?.timeframes?.length ? availableData.timeframes : TIMEFRAME_OPTIONS;

  const currentIndex = monthOptions.findIndex((m) => m.year === year && m.month === month);
  const hasPrev = currentIndex >= 0 && currentIndex < monthOptions.length - 1;
  const hasNext = currentIndex > 0;
  const go = (i: number) => onMonthChange(monthOptions[i].year, monthOptions[i].month);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="fx-seg sm items-center" aria-label="Chọn tháng">
        <button type="button" aria-label="Tháng trước" disabled={!hasPrev} className="disabled:opacity-30"
          onClick={() => hasPrev && go(currentIndex + 1)}>
          <ChevronLeft size={14} strokeWidth={S} />
        </button>
        <select
          aria-label="Tháng"
          value={`${year}-${month}`}
          onChange={(e) => {
            const [y, m] = e.target.value.split("-").map(Number);
            onMonthChange(y, m);
          }}
          className="h-7 cursor-pointer appearance-none bg-transparent px-2 text-center text-[12px] outline-none num"
        >
          {currentIndex < 0 && <option value={`${year}-${month}`}>{monthLabel(year, month)}</option>}
          {monthOptions.map((o) => (
            <option key={`${o.year}-${o.month}`} value={`${o.year}-${o.month}`} style={{ background: "#1c2236", color: "#f3f4f8" }}>
              {o.label}
            </option>
          ))}
        </select>
        <button type="button" aria-label="Tháng sau" disabled={!hasNext} className="disabled:opacity-30"
          onClick={() => hasNext && go(currentIndex - 1)}>
          <ChevronRight size={14} strokeWidth={S} />
        </button>
      </div>

      {onSymbolChange && (
        <SelectPill label="Chọn coin" value={symbol ?? ALL} onChange={(v) => onSymbolChange(v === ALL ? undefined : v)}
          options={[{ value: ALL, label: "Tất cả coin" }, ...COINS.map((c) => ({ value: c, label: coinBase(c) }))]} />
      )}
      {onStrategyVersionChange && (
        <SelectPill label="Chọn phiên bản chiến lược"
          value={strategyVersion !== undefined ? String(strategyVersion) : ALL}
          onChange={(v) => onStrategyVersionChange(v === ALL ? undefined : Number(v))}
          options={[{ value: ALL, label: "Mọi phiên bản" }, ...versions.map((v) => ({ value: String(v), label: `Phiên bản v${v}` }))]} />
      )}
      {onTimeframeChange && (
        <SelectPill label="Chọn khung thời gian tín hiệu" value={timeframe ?? ALL}
          onChange={(v) => onTimeframeChange(v === ALL ? undefined : (v as TimeframeFilter))}
          options={[{ value: ALL, label: "Mọi khung giờ" }, ...timeframes.map((t) => ({ value: t, label: `Khung ${t}` }))]} />
      )}
    </div>
  );
}
