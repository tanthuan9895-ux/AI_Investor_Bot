"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAvailableMonths } from "../hooks/use-analytics";
import type { TimeframeFilter } from "@/types";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const SYMBOL_OPTIONS = ["All", "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"];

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

const TIMEFRAME_OPTIONS: TimeframeFilter[] = ["1h", "4h", "1d"];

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
    .map((m) => ({ ...m, label: `${MONTH_NAMES[m.month - 1]} ${m.year}` }));
}

export function MonthSelector({
  year,
  month,
  symbol,
  strategyVersion,
  timeframe,
  onMonthChange,
  onSymbolChange,
  onStrategyVersionChange,
  onTimeframeChange,
}: MonthSelectorProps) {
  const { data: availableData } = useAvailableMonths();

  const monthOptions = useMemo(
    () => buildMonthOptions(availableData?.months),
    [availableData],
  );
  const versions = availableData?.strategy_versions ?? [];

  const currentIndex = monthOptions.findIndex((m) => m.year === year && m.month === month);
  const hasPrev = currentIndex < monthOptions.length - 1;
  const hasNext = currentIndex > 0;

  function goPrev() {
    if (!hasPrev) return;
    const prev = monthOptions[currentIndex + 1];
    onMonthChange(prev.year, prev.month);
  }

  function goNext() {
    if (!hasNext) return;
    const next = monthOptions[currentIndex - 1];
    onMonthChange(next.year, next.month);
  }

  const displayLabel = `${MONTH_NAMES[month - 1]} ${year}`;

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      {/* Month navigation */}
      <div className="glass-panel inline-flex items-center gap-0.5 h-10 px-1">
        <Button
          variant="outline"
          size="icon-sm"
          className="h-8 w-8 border-0 bg-transparent hover:bg-[var(--glass-highlight)]"
          onClick={goPrev}
          disabled={!hasPrev}
          aria-label="Previous month"
        >
          <ChevronLeft className="size-3.5" />
        </Button>

        <Select
          value={`${year}-${month}`}
          onValueChange={(val) => {
            if (!val) return;
            const [y, m] = val.split("-").map(Number);
            onMonthChange(y, m);
          }}
        >
          <SelectTrigger className="h-8 min-w-[160px] bg-transparent border-0 text-[13px]">
            <Calendar className="size-3 text-[var(--text-tertiary)]" />
            <SelectValue>{displayLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {monthOptions.map((opt) => (
              <SelectItem key={`${opt.year}-${opt.month}`} value={`${opt.year}-${opt.month}`}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          size="icon-sm"
          className="h-8 w-8 border-0 bg-transparent hover:bg-[var(--glass-highlight)]"
          onClick={goNext}
          disabled={!hasNext}
          aria-label="Next month"
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>

      {/* Symbol filter */}
      {onSymbolChange && (
        <Select
          value={symbol ?? "All"}
          onValueChange={(val) => {
            if (!val) return;
            onSymbolChange(val === "All" ? undefined : val);
          }}
        >
          <SelectTrigger className="h-8 min-w-[110px] bg-[var(--bg-elevated)] border-[var(--border-subtle)] rounded-lg text-[13px]">
            <SelectValue>{symbol ?? "All Coins"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {SYMBOL_OPTIONS.map((s) => (
              <SelectItem key={s} value={s}>
                {s === "All" ? "All Coins" : s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Strategy version filter */}
      {onStrategyVersionChange && (
        <Select
          value={strategyVersion !== undefined ? String(strategyVersion) : "All"}
          onValueChange={(val) => {
            if (!val) return;
            onStrategyVersionChange(val === "All" ? undefined : Number(val));
          }}
        >
          <SelectTrigger className="h-8 min-w-[110px] bg-[var(--bg-elevated)] border-[var(--border-subtle)] rounded-lg text-[13px]">
            <SelectValue>{strategyVersion !== undefined ? `v${strategyVersion}` : "All versions"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All versions</SelectItem>
            {versions.map((v) => (
              <SelectItem key={v} value={String(v)}>
                v{v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Signal timeframe filter */}
      {onTimeframeChange && (
        <Select
          value={timeframe ?? "All"}
          onValueChange={(val) => {
            if (!val) return;
            onTimeframeChange(val === "All" ? undefined : (val as TimeframeFilter));
          }}
        >
          <SelectTrigger className="h-8 min-w-[110px] bg-[var(--bg-elevated)] border-[var(--border-subtle)] rounded-lg text-[13px]">
            <SelectValue>{timeframe ?? "All timeframes"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All timeframes</SelectItem>
            {TIMEFRAME_OPTIONS.map((tf) => (
              <SelectItem key={tf} value={tf}>
                {tf}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
