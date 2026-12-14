"use client";

import { useState } from "react";
import { GitBranch } from "lucide-react";
import { cn } from "cn";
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
  if (value === null || value === undefined) return <span className="text-muted-foreground">--</span>;
  return (
    <span className={cn("font-data", value >= 0 ? "text-success" : "text-danger")}>
      {formatPnl(value)}
    </span>
  );
}

function RMultipleCell({ value }: { value: number | null }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">--</span>;
  return (
    <span className={cn("font-data", value >= 0 ? "text-success" : "text-danger")}>
      {formatRR(value)}
    </span>
  );
}

function OutcomeRow({ outcome }: { outcome: TradeOutcome }) {
  return (
    <tr className="border-b border-border/30 last:border-0 transition-colors hover:bg-muted/20 h-8">
      <td className="px-2 py-0 font-data text-caption">{outcome.symbol}</td>
      <td className="px-2 py-0 text-metadata font-medium uppercase text-muted-foreground">{outcome.population}</td>
      <td className="px-2 py-0">
        <span className={cn("font-data text-metadata font-medium", outcome.direction === "LONG" ? "text-success" : "text-danger")}>
          {outcome.direction}
        </span>
      </td>
      <td className="px-2 py-0 text-right font-data text-caption">
        {formatPrice(outcome.entry_price)}
      </td>
      <td className="px-2 py-0 text-right font-data text-caption">
        {outcome.exit_price !== null ? formatPrice(outcome.exit_price) : "--"}
      </td>
      <td className="px-2 py-0 text-right text-caption">
        <PnlCell value={outcome.net_pnl} />
      </td>
      <td className="px-2 py-0 text-right text-caption">
        <RMultipleCell value={outcome.r_multiple} />
      </td>
      <td className="px-2 py-0 text-metadata text-muted-foreground">
        {outcome.market_regime ?? "--"}
      </td>
      <td className="px-2 py-0 text-metadata text-muted-foreground">
        {outcome.exit_reason ?? "--"}
      </td>
      <td className="px-2 py-0 text-right font-data text-caption">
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
    <div className="flex flex-col gap-3">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={population} onValueChange={(v) => setPopulation(v ?? "")}>
          <SelectTrigger size="sm" className="w-36 h-7 text-caption">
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
          className="h-7 w-32 text-caption"
        />
      </div>

      <div className="rounded-md border border-border bg-card p-3">
        <div className="flex items-center gap-2 mb-2">
          <GitBranch className="size-3.5 text-muted-foreground" />
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Trade Outcomes</span>
        </div>
        {isLoading ? (
          <div className="space-y-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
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
                <tr className="border-b border-border/50">
                  <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Symbol</th>
                  <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Pop.</th>
                  <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Dir.</th>
                  <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Entry</th>
                  <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Exit</th>
                  <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">PnL</th>
                  <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">R Mult</th>
                  <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Regime</th>
                  <th className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">Exit</th>
                  <th className="px-2 py-1 text-right text-metadata font-medium uppercase tracking-wider text-muted-foreground">Score</th>
                </tr>
              </thead>
              <tbody>
                {(data?.outcomes ?? []).map((outcome) => (
                  <OutcomeRow key={outcome.signal_uid} outcome={outcome} />
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-metadata text-muted-foreground">
              WATCHLIST and REJECTED outcomes are hypothetical. They show modeled results, not real trades.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
