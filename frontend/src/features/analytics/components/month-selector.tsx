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

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const SYMBOL_OPTIONS = ["All", "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"];

interface MonthSelectorProps {
  year: number;
  month: number;
  symbol?: string;
  onMonthChange: (year: number, month: number) => void;
  onSymbolChange?: (symbol: string | undefined) => void;
}

export function MonthSelector({
  year,
  month,
  symbol,
  onMonthChange,
  onSymbolChange,
}: MonthSelectorProps) {
  const { data: availableData } = useAvailableMonths();

  const monthOptions = useMemo(() => {
    if (!availableData?.months?.length) {
      return [{ year, month, label: `${MONTH_NAMES[month - 1]} ${year}` }];
    }
    return availableData.months
      .map((m) => ({
        ...m,
        label: `${MONTH_NAMES[m.month - 1]} ${m.year}`,
      }))
      .sort((a, b) => b.year - a.year || b.month - a.month);
  }, [availableData, year, month]);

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
    </div>
  );
}
