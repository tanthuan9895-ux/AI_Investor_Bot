"use client";

import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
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
    <div className="flex items-center gap-3">
      <span className="w-20 text-xs text-muted-foreground capitalize">
        {label}
      </span>
      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-8 text-xs text-right font-medium tabular-nums">
        {value}
      </span>
    </div>
  );
}

export function StrategyConfigCard() {
  const { data: config, isLoading, isError, refetch } = useStrategyConfig();

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Strategy Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-6 w-48" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isError || !config) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Strategy Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorState
            title="Failed to load strategy config"
            onRetry={() => refetch()}
          />
        </CardContent>
      </Card>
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings2 className="size-4" />
          Strategy Configuration
        </CardTitle>
        <CardDescription className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            v{config.version}
          </span>
          <span>-</span>
          <span>{config.name}</span>
          <StatusBadge
            status={config.is_active ? "HEALTHY" : "DEGRADED"}
            size="sm"
          />
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Risk Parameters */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Shield className="size-3" />
            Risk Parameters
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">
                Paper Equity
              </span>
              <p className="text-sm font-semibold">
                {formatCurrency(config.paper_equity, 0)}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">
                Risk Per Trade
              </span>
              <p className="text-sm font-semibold">
                {formatPercent(config.risk_per_trade_pct)}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">
                Max Positions
              </span>
              <p className="text-sm font-semibold">
                {formatNumber(config.max_concurrent_positions)}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Min R:R</span>
              <p className="text-sm font-semibold">
                {config.min_reward_risk_ratio.toFixed(1)}:1
              </p>
            </div>
          </div>
        </div>

        {/* Fee Assumptions */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <DollarSign className="size-3" />
            Fee Assumptions
          </h4>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Maker Fee</span>
              <p className="text-sm font-semibold">
                {config.maker_fee_pct.toFixed(3)}%
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Taker Fee</span>
              <p className="text-sm font-semibold">
                {config.taker_fee_pct.toFixed(3)}%
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Slippage</span>
              <p className="text-sm font-semibold">
                {config.slippage_pct.toFixed(3)}%
              </p>
            </div>
          </div>
        </div>

        {/* Score Weights & Thresholds */}
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <BarChart3 className="size-3" />
              Score Weights
            </h4>
            <div className="space-y-2">
              <WeightBar
                label="Trend"
                value={config.score_weights.trend}
                max={weightMax}
              />
              <WeightBar
                label="Pullback"
                value={config.score_weights.pullback}
                max={weightMax}
              />
              <WeightBar
                label="Momentum"
                value={config.score_weights.momentum}
                max={weightMax}
              />
              <WeightBar
                label="Volume"
                value={config.score_weights.volume}
                max={weightMax}
              />
              <WeightBar
                label="R:R"
                value={config.score_weights.rr}
                max={weightMax}
              />
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Target className="size-3" />
              Score Thresholds
            </h4>
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-md border border-danger/20 bg-danger/5 px-3 py-2">
                <span className="text-xs text-danger font-medium">
                  Reject Below
                </span>
                <span className="text-sm font-semibold text-danger">
                  {config.score_thresholds.reject_below}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-warning/20 bg-warning/5 px-3 py-2">
                <span className="text-xs text-warning font-medium">
                  Watchlist Below
                </span>
                <span className="text-sm font-semibold text-warning">
                  {config.score_thresholds.watchlist_below}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-success/20 bg-success/5 px-3 py-2">
                <span className="text-xs text-success font-medium">
                  Strong Above
                </span>
                <span className="text-sm font-semibold text-success">
                  {config.score_thresholds.strong_above}
                </span>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
