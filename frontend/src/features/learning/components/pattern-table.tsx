"use client";

import { useState } from "react";
import { GitBranch } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatNumber,
  formatPnl,
  formatRR,
  formatPrice,
} from "@/lib/formatters";
import { useOutcomes } from "../hooks/use-learning";
import type { TradeOutcome } from "../api/learning-api";

const POPULATION_OPTIONS = [
  { value: "", label: "All Populations" },
  { value: "EXECUTED", label: "Executed" },
  { value: "WATCHLIST", label: "Watchlist" },
  { value: "REJECTED", label: "Rejected" },
];

function PnlCell({ value }: { value: number | null }) {
  if (value === null || value === undefined) return <span className="text-tm">--</span>;
  return (
    <span className={cn("font-mono", value >= 0 ? "text-positive" : "text-negative")}>
      {formatPnl(value)}
    </span>
  );
}

function RMultipleCell({ value }: { value: number | null }) {
  if (value === null || value === undefined) return <span className="text-tm">--</span>;
  return (
    <span className={cn("font-mono", value >= 0 ? "text-positive" : "text-negative")}>
      {formatRR(value)}
    </span>
  );
}

function OutcomeRow({ outcome }: { outcome: TradeOutcome }) {
  return (
    <tr className="border-b border-subtle/50 last:border-0 transition-colors hover:bg-surface-2/30 h-11">
      <td className="px-2 py-0 font-mono text-[13px] text-tp">{outcome.symbol}</td>
      <td className="px-2 py-0 text-[11px] font-medium uppercase text-tm">{outcome.population}</td>
      <td className="px-2 py-0">
        <span className={cn("font-mono text-[11px] font-medium", outcome.direction === "LONG" ? "text-positive" : "text-negative")}>
          {outcome.direction}
        </span>
      </td>
      <td className="px-2 py-0 text-right font-mono text-[13px] text-tp">
        {formatPrice(outcome.entry_price)}
      </td>
      <td className="px-2 py-0 text-right font-mono text-[13px] text-tp">
        {outcome.exit_price !== null ? formatPrice(outcome.exit_price) : "--"}
      </td>
      <td className="px-2 py-0 text-right text-[13px]">
        <PnlCell value={outcome.net_pnl} />
      </td>
      <td className="px-2 py-0 text-right text-[13px]">
        <RMultipleCell value={outcome.r_multiple} />
      </td>
      <td className="px-2 py-0 text-[11px] text-tm">
        {outcome.market_regime ?? "--"}
      </td>
      <td className="px-2 py-0 text-[11px] text-tm">
        {outcome.exit_reason ?? "--"}
      </td>
      <td className="px-2 py-0 text-right font-mono text-[13px] text-tp">
        {outcome.score_total !== null ? formatNumber(outcome.score_total, 1) : "--"}
      </td>
    </tr>
  );
}

export function PatternTable() {
  const [population, setPopulation] = useState("");
  const [symbol, setSymbol] = useState("");

  const { data, isLoading, isError, refetch } = useOutcomes({
    population: population || undefined,
    symbol: symbol || undefined,
    limit: 50,
  });

  if (isError) {
    return <ErrorState message="Failed to load outcomes." onRetry={() => refetch()} />;
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={population} onValueChange={(v) => setPopulation(v ?? "")}>
          <SelectTrigger size="sm" className="w-36 h-7 text-[13px]">
            <SelectValue placeholder="All Populations" />
          </SelectTrigger>
          <SelectContent>
            {POPULATION_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          placeholder="Filter symbol..."
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          className="h-7 w-32 text-[13px]"
        />
      </div>

      <div className="rounded-lg bg-surface-1 p-4">
        <div className="flex items-center gap-2 mb-3">
          <GitBranch className="size-3.5 text-tm" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Trade Outcomes</span>
        </div>
        {isLoading ? (
          <div className="space-y-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : (data?.outcomes ?? []).length === 0 ? (
          <EmptyState
            icon={GitBranch}
            title="No outcomes found"
            description="Adjust filters or wait for trades to generate outcome data."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-subtle bg-surface-2/50">
                  <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">Symbol</th>
                  <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">Pop.</th>
                  <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">Dir.</th>
                  <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">Entry</th>
                  <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">Exit</th>
                  <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">PnL</th>
                  <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">R Mult</th>
                  <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">Regime</th>
                  <th className="px-2 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-tm">Exit</th>
                  <th className="px-2 py-2 text-right text-[11px] font-medium uppercase tracking-wider text-tm">Score</th>
                </tr>
              </thead>
              <tbody>
                {(data?.outcomes ?? []).map((outcome) => (
                  <OutcomeRow key={outcome.signal_uid} outcome={outcome} />
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[11px] text-tm">
              WATCHLIST and REJECTED outcomes are hypothetical. They show modeled results, not real trades.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
