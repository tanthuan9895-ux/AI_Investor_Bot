"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface SignalFilters {
  symbol: string;
  status: string;
  direction: string;
}

interface SignalFiltersProps {
  filters: SignalFilters;
  onChange: (filters: SignalFilters) => void;
}

const SYMBOLS = ["All", "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"];
const STATUSES = [
  "All",
  "REJECT",
  "WATCHLIST",
  "TRADE_PROPOSAL",
  "STRONG_PROPOSAL",
];
const DIRECTIONS = ["All", "LONG", "SHORT"];

export function SignalFiltersBar({ filters, onChange }: SignalFiltersProps) {
  return (
    <div className="flex items-center gap-2 rounded border border-border/50 bg-surface px-3 py-1.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground mr-1">
        Filters
      </span>

      <Select
        value={filters.symbol}
        onValueChange={(val) => onChange({ ...filters, symbol: val as string })}
      >
        <SelectTrigger size="sm" className="h-7 w-28 text-caption bg-transparent border-border/50">
          <SelectValue placeholder="Symbol" />
        </SelectTrigger>
        <SelectContent>
          {SYMBOLS.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={filters.status}
        onValueChange={(val) => onChange({ ...filters, status: val as string })}
      >
        <SelectTrigger size="sm" className="h-7 w-36 text-caption bg-transparent border-border/50">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          {STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {s.replace(/_/g, " ")}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={filters.direction}
        onValueChange={(val) =>
          onChange({ ...filters, direction: val as string })
        }
      >
        <SelectTrigger size="sm" className="h-7 w-24 text-caption bg-transparent border-border/50">
          <SelectValue placeholder="Direction" />
        </SelectTrigger>
        <SelectContent>
          {DIRECTIONS.map((d) => (
            <SelectItem key={d} value={d}>
              {d}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
