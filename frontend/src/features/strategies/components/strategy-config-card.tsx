"use client";

import { StatusBadge } from "@/components/common/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/common/error-state";
import { formatCurrency, formatPercent, formatNumber } from "@/lib/formatters";
import { useStrategyConfig } from "../hooks/use-strategies";
import {
  Settings2,
  Shield,
  DollarSign,
  BarChart3,
  Target,
} from "lucide-react";

function WeightBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div className="flex items-center gap-2 h-6">
      <span className="w-16 text-metadata text-muted-foreground capitalize truncate">
        {label}
      </span>
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-6 font-data text-metadata text-right font-medium">
        {value}
      </span>
    </div>
  );
}

export function StrategyConfigCard() {
  const { data: config, isLoading, isError, refetch } = useStrategyConfig();

  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <Skeleton className="h-5 w-48 mb-3" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !config) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <ErrorState
          title="Failed to load strategy config"
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const weightMax = Math.max(
    config.score_weights.trend,
    config.score_weights.pullback,
    config.score_weights.momentum,
    config.score_weights.volume,
    config.score_weights.rr,
  );

  return (
    <div className="rounded-md border border-border bg-card p-3">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <Settings2 className="size-3.5 text-muted-foreground" />
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Strategy Configuration</span>
        <span className="font-data text-caption font-medium text-foreground ml-1">v{config.version}</span>
        <span className="text-metadata text-muted-foreground">{config.name}</span>
        <StatusBadge status={config.is_active ? "HEALTHY" : "DEGRADED"} size="sm" />
      </div>

      <div className="space-y-3">
        {/* Risk Parameters — dense 2-col key-value */}
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <Shield className="size-3 text-muted-foreground" />
            <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Risk Parameters</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1">
            {[
              { label: "Paper Equity", value: formatCurrency(config.paper_equity, 0) },
              { label: "Risk Per Trade", value: formatPercent(config.risk_per_trade_pct) },
              { label: "Max Positions", value: formatNumber(config.max_concurrent_positions) },
              { label: "Min R:R", value: `${config.min_reward_risk_ratio.toFixed(1)}:1` },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between h-7">
                <span className="text-metadata text-muted-foreground">{item.label}</span>
                <span className="font-data text-caption font-medium">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Fee Assumptions */}
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <DollarSign className="size-3 text-muted-foreground" />
            <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Fee Assumptions</span>
          </div>
          <div className="grid grid-cols-3 gap-x-6">
            {[
              { label: "Maker Fee", value: `${config.maker_fee_pct.toFixed(3)}%` },
              { label: "Taker Fee", value: `${config.taker_fee_pct.toFixed(3)}%` },
              { label: "Slippage", value: `${config.slippage_pct.toFixed(3)}%` },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between h-7">
                <span className="text-metadata text-muted-foreground">{item.label}</span>
                <span className="font-data text-caption font-medium">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Score Weights & Thresholds */}
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <BarChart3 className="size-3 text-muted-foreground" />
              <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Score Weights</span>
            </div>
            <div className="space-y-0.5">
              <WeightBar label="Trend" value={config.score_weights.trend} max={weightMax} />
              <WeightBar label="Pullback" value={config.score_weights.pullback} max={weightMax} />
              <WeightBar label="Momentum" value={config.score_weights.momentum} max={weightMax} />
              <WeightBar label="Volume" value={config.score_weights.volume} max={weightMax} />
              <WeightBar label="R:R" value={config.score_weights.rr} max={weightMax} />
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <Target className="size-3 text-muted-foreground" />
              <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Score Thresholds</span>
            </div>
            <div className="space-y-1">
              {[
                { label: "Reject Below", value: config.score_thresholds.reject_below, color: "text-danger border-danger/20" },
                { label: "Watchlist Below", value: config.score_thresholds.watchlist_below, color: "text-warning border-warning/20" },
                { label: "Strong Above", value: config.score_thresholds.strong_above, color: "text-success border-success/20" },
              ].map((item) => (
                <div key={item.label} className={`flex items-center justify-between h-7 rounded-sm border px-2 ${item.color}`}>
                  <span className="text-metadata font-medium">{item.label}</span>
                  <span className="font-data text-caption font-semibold">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
