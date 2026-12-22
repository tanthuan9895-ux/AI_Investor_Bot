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
    <div className="flex items-center gap-2 h-7">
      <span className="w-16 text-[11px] text-[var(--text-muted)] capitalize truncate">
        {label}
      </span>
      <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
        <div
          className="h-full rounded-full bg-[var(--accent-violet)] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-6 font-mono text-[11px] text-right font-medium text-[var(--text-primary)]">
        {value}
      </span>
    </div>
  );
}

export function StrategyConfigCard() {
  const { data: config, isLoading, isError, refetch } = useStrategyConfig();

  if (isLoading) {
    return (
      <div className="glass-panel p-5">
        <Skeleton className="h-5 w-48 mb-4" />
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
      <div className="glass-panel p-5">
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
    <div className="glass-panel p-5">
      {/* Header */}
      <div className="flex items-center gap-2 mb-5">
        <Settings2 className="size-3.5 text-[var(--text-muted)]" />
        <span className="label-text">Strategy Configuration</span>
        <span className="font-mono text-[13px] font-medium text-[var(--text-primary)] ml-1">v{config.version}</span>
        <span className="text-[11px] text-[var(--text-muted)]">{config.name}</span>
        <StatusBadge status={config.is_active ? "HEALTHY" : "DEGRADED"} size="sm" />
      </div>

      <div className="space-y-5">
        {/* Risk Parameters */}
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <Shield className="size-3 text-[var(--text-muted)]" />
            <span className="label-text">Risk Parameters</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1">
            {[
              { label: "Paper Equity", value: formatCurrency(config.paper_equity, 0) },
              config.strategy_type === "SMA_TREND"
                ? {
                    label: "Rule",
                    value:
                      `Daily close vs SMA${config.sma_length ?? 50}, size ${formatPercent(config.vol_target_pct ?? 10)} / vol` +
                      (config.short_module ? ` + short when BTC < SMA${config.regime_sma_length ?? 100}` : ""),
                  }
                : { label: "Risk Per Trade", value: formatPercent(config.risk_per_trade_pct) },
              {
                label: "Max Position Size",
                value: config.max_position_pct != null ? `${formatPercent(config.max_position_pct)} of equity` : "No cap",
              },
              { label: "Max Positions", value: formatNumber(config.max_concurrent_positions) },
              { label: "Min R:R", value: `${config.min_reward_risk_ratio.toFixed(1)}:1` },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between h-8">
                <span className="text-[11px] text-[var(--text-muted)]">{item.label}</span>
                <span className="font-mono text-[13px] font-medium text-[var(--text-primary)]">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Fee Assumptions */}
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <DollarSign className="size-3 text-[var(--text-muted)]" />
            <span className="label-text">Fee Assumptions</span>
          </div>
          <div className="grid grid-cols-3 gap-x-6">
            {[
              { label: "Maker Fee", value: `${config.maker_fee_pct.toFixed(3)}%` },
              { label: "Taker Fee", value: `${config.taker_fee_pct.toFixed(3)}%` },
              { label: "Slippage", value: `${config.slippage_pct.toFixed(3)}%` },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between h-8">
                <span className="text-[11px] text-[var(--text-muted)]">{item.label}</span>
                <span className="font-mono text-[13px] font-medium text-[var(--text-primary)]">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Score Weights & Thresholds */}
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <BarChart3 className="size-3 text-[var(--text-muted)]" />
              <span className="label-text">Score Weights</span>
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
            <div className="flex items-center gap-1.5 mb-2">
              <Target className="size-3 text-[var(--text-muted)]" />
              <span className="label-text">Score Thresholds</span>
            </div>
            <div className="space-y-1.5">
              {[
                { label: "Reject Below", value: config.score_thresholds.reject_below, color: "text-[var(--loss)] border-[var(--loss)]/20 bg-[var(--loss-muted)]" },
                { label: "Watchlist Below", value: config.score_thresholds.watchlist_below, color: "text-[var(--caution)] border-[var(--caution)]/20 bg-[var(--caution-muted)]" },
                { label: "Strong Above", value: config.score_thresholds.strong_above, color: "text-[var(--profit)] border-[var(--profit)]/20 bg-[var(--profit-muted)]" },
              ].map((item) => (
                <div key={item.label} className={`flex items-center justify-between h-8 rounded-lg border px-3 ${item.color}`}>
                  <span className="text-[11px] font-medium">{item.label}</span>
                  <span className="font-mono text-[13px] font-semibold">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
