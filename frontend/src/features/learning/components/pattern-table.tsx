"use client";

import { useState } from "react";
import { GitBranch } from "lucide-react";
import { cn } from "cn";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/common/status-badge";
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
    <span className={cn("font-mono", value >= 0 ? "text-success" : "text-danger")}>
      {formatPnl(value)}
    </span>
  );
}

function RMultipleCell({ value }: { value: number | null }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">--</span>;
  return (
    <span className={cn("font-mono", value >= 0 ? "text-success" : "text-danger")}>
      {formatRR(value)}
    </span>
  );
}

function OutcomeRow({ outcome }: { outcome: TradeOutcome }) {
  return (
    <tr className="border-b border-border/50 transition-colors hover:bg-muted/30">
      <td className="px-3 py-2 font-mono text-xs">{outcome.symbol}</td>
      <td className="px-3 py-2">
        <StatusBadge status={outcome.population} size="sm" />
      </td>
      <td className="px-3 py-2">
        <span
          className={cn(
            "inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-medium",
            outcome.direction === "LONG"
              ? "bg-success/10 text-success"
              : "bg-danger/10 text-danger",
          )}
        >
          {outcome.direction}
        </span>
      </td>
      <td className="px-3 py-2 text-right font-mono text-xs">
        {formatPrice(outcome.entry_price)}
      </td>
      <td className="px-3 py-2 text-right font-mono text-xs">
        {outcome.exit_price !== null ? formatPrice(outcome.exit_price) : "--"}
      </td>
      <td className="px-3 py-2 text-right">
        <PnlCell value={outcome.net_pnl} />
      </td>
      <td className="px-3 py-2 text-right">
        <RMultipleCell value={outcome.r_multiple} />
      </td>
      <td className="px-3 py-2 text-xs text-muted-foreground">
        {outcome.market_regime ?? "--"}
      </td>
      <td className="px-3 py-2 text-xs text-muted-foreground">
        {outcome.exit_reason ?? "--"}
      </td>
      <td className="px-3 py-2 text-right font-mono text-xs">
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
    <div className="flex flex-col gap-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={population} onValueChange={(v) => setPopulation(v ?? "")}>
          <SelectTrigger size="sm" className="w-40">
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
          placeholder="Filter by symbol..."
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          className="h-7 w-36 text-sm"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitBranch className="size-4 text-muted-foreground" />
            Trade Outcomes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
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
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Symbol</th>
                    <th className="px-3 py-2 font-medium">Population</th>
                    <th className="px-3 py-2 font-medium">Direction</th>
                    <th className="px-3 py-2 text-right font-medium">Entry</th>
                    <th className="px-3 py-2 text-right font-medium">Exit</th>
                    <th className="px-3 py-2 text-right font-medium">PnL</th>
                    <th className="px-3 py-2 text-right font-medium">R Multiple</th>
                    <th className="px-3 py-2 font-medium">Regime</th>
                    <th className="px-3 py-2 font-medium">Exit Reason</th>
                    <th className="px-3 py-2 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.outcomes ?? []).map((outcome) => (
                    <OutcomeRow key={outcome.signal_uid} outcome={outcome} />
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                WATCHLIST and REJECTED outcomes are hypothetical. They show modeled results, not real trades.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
