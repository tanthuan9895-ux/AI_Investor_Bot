"use client";

import { cn } from "@/lib/utils";
import {
  BarChart3,
  Activity,
  Zap,
  UserCheck,
  ArrowRightLeft,
  Target,
  Eye,
  AlertTriangle,
} from "lucide-react";
import { StatusBadge } from "@/components/common/status-badge";
import {
  formatDateTime,
  formatCurrency,
  formatPrice,
  formatPnl,
  formatPercent,
  formatRR,
  formatNumber,
} from "@/lib/formatters";
import type { LucideIcon } from "lucide-react";
import type { ReplayDetail } from "@/types/replay";

// ---------------------------------------------------------------------------
// Timeline step scaffold
// ---------------------------------------------------------------------------

interface TimelineStepProps {
  icon: LucideIcon;
  title: string;
  timestamp?: string | null;
  active: boolean;
  isLast?: boolean;
  warning?: string;
  children: React.ReactNode;
}

function TimelineStep({
  icon: Icon,
  title,
  timestamp,
  active,
  isLast = false,
  warning,
  children,
}: TimelineStepProps) {
  return (
    <div className="relative flex gap-4">
      {/* Vertical connecting line */}
      {!isLast && (
        <div
          className={cn(
            "absolute left-[15px] top-9 bottom-0 w-px",
            active ? "bg-[var(--accent-violet)]/30" : "bg-[var(--border-subtle)]",
          )}
        />
      )}

      {/* Icon circle (dot colored by type) */}
      <div
        className={cn(
          "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full",
          active
            ? "bg-[var(--accent-violet-muted)] text-[var(--accent-violet)]"
            : "bg-[var(--bg-elevated)] text-[var(--text-muted)]",
        )}
      >
        <Icon className="size-4" />
      </div>

      {/* Content */}
      <div className="flex-1 pb-8">
        <div className="flex items-center gap-2">
          <h4
            className={cn(
              "text-[14px] font-semibold",
              active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
            )}
          >
            {title}
          </h4>
          {timestamp && (
            <span className="text-[11px] text-[var(--text-muted)]">
              {formatDateTime(timestamp)}
            </span>
          )}
        </div>

        {warning && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-[var(--caution)]/20 bg-[var(--caution-muted)]/20 px-3 py-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--caution)]" />
            <p className="text-[12px] font-medium text-[var(--caution)]">{warning}</p>
          </div>
        )}

        <div className={cn("mt-2 glass-panel p-4", !active && "opacity-60")}>
          {children}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Data-display helpers
// ---------------------------------------------------------------------------

function DataRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-[12px]">
      <span className="text-[var(--text-muted)]">{label}</span>
      <span className="font-medium font-mono text-[var(--text-primary)]">{value}</span>
    </div>
  );
}

function PnlValue({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span>--</span>;
  const isPositive = value >= 0;
  return (
    <span className={cn(isPositive ? "text-[var(--profit)]" : "text-[var(--loss)]")}>
      {formatPnl(value)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface DecisionTimelineProps {
  data: ReplayDetail;
}

export function DecisionTimeline({ data }: DecisionTimelineProps) {
  const { signal, decision, feature_snapshot, execution, outcome, subsequent_price_evolution, strategy_config } = data;

  const hasExecution = !!execution;
  const hasOutcome = !!outcome;
  const isHypothetical = outcome?.is_hypothetical ?? false;
  const hasSubsequent = subsequent_price_evolution?.candles?.length > 0;

  // Determine which steps are active (completed/have data)
  const step1Active = true;
  const step2Active = !!feature_snapshot;
  const step3Active = true;
  const step4Active = !!decision.approval_status;
  const step5Active = hasExecution;
  const step6Active = hasExecution && execution.exit_price !== null;
  const step7Active = (isHypothetical && hasOutcome) || hasSubsequent;

  // Determine last active step for line rendering
  const totalSteps = step7Active ? 7 : step6Active ? 6 : step5Active ? 5 : step4Active ? 4 : 3;

  return (
    <div className="space-y-0">
      {/* Step 1: Market Snapshot */}
      <TimelineStep
        icon={BarChart3}
        title="Market Snapshot"
        timestamp={signal.created_at}
        active={step1Active}
      >
        <div className="space-y-1.5">
          {feature_snapshot && (
            <DataRow label="Market Regime" value={
              <StatusBadge status={feature_snapshot.market_regime} size="sm" />
            } />
          )}
          {signal.trend_1d && (
            <DataRow label="Daily Trend" value={signal.trend_1d} />
          )}
          {signal.trend_4h && (
            <DataRow label="4H Trend" value={signal.trend_4h} />
          )}
          <DataRow
            label="Candles Available"
            value={`${data.candles_at_signal_time.length} candles`}
          />
        </div>
      </TimelineStep>

      {/* Step 2: Indicator Snapshot */}
      <TimelineStep
        icon={Activity}
        title="Indicator Snapshot"
        timestamp={feature_snapshot?.snapshot_time}
        active={step2Active}
      >
        {feature_snapshot ? (
          <div className="space-y-3">
            {(["d1", "h4", "h1"] as const).map((tf) => {
              const ind = feature_snapshot[tf];
              return (
                <div key={tf}>
                  <p className="mb-1 text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                    {tf === "d1" ? "1D" : tf === "h4" ? "4H" : "1H"}
                  </p>
                  <div className="space-y-1">
                    <DataRow label="Close" value={formatPrice(ind.close)} />
                    <DataRow label="RSI" value={formatNumber(ind.rsi, 1)} />
                    <DataRow label="ATR" value={formatPrice(ind.atr)} />
                    {ind.volume_ratio !== undefined && (
                      <DataRow label="Vol Ratio" value={formatNumber(ind.volume_ratio, 2)} />
                    )}
                  </div>
                </div>
              );
            })}
            <p className="text-[11px] text-[var(--text-muted)] italic">
              Indicators as known at {formatDateTime(feature_snapshot.snapshot_time)}
            </p>
          </div>
        ) : (
          <p className="text-[12px] text-[var(--text-secondary)]">No feature snapshot available</p>
        )}
      </TimelineStep>

      {/* Step 3: Signal Generated */}
      <TimelineStep
        icon={Zap}
        title="Signal Generated"
        timestamp={signal.created_at}
        active={step3Active}
      >
        <div className="space-y-1.5">
          <DataRow label="Symbol" value={`${signal.symbol} ${signal.direction}`} />
          {strategy_config && (
            <DataRow label="Strategy" value={`v${signal.strategy_version} - ${strategy_config.name}`} />
          )}
          {!strategy_config && (
            <DataRow label="Strategy Version" value={`v${signal.strategy_version}`} />
          )}
          <DataRow label="Total Score" value={signal.score.total} />
          <DataRow label="Trend" value={`${signal.score.trend}/25`} />
          <DataRow label="Pullback" value={`${signal.score.pullback}/25`} />
          <DataRow label="Momentum" value={`${signal.score.momentum}/20`} />
          <DataRow label="Volume" value={`${signal.score.volume}/15`} />
          <DataRow label="R:R" value={`${signal.score.rr}/15`} />
          <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
            <DataRow label="Entry" value={formatPrice(signal.trade_plan.entry_price)} />
            <DataRow label="Stop Loss" value={formatPrice(signal.trade_plan.stop_loss)} />
            <DataRow label="Take Profit" value={formatPrice(signal.trade_plan.take_profit)} />
            <DataRow label="Planned R:R" value={formatRR(signal.trade_plan.planned_rr)} />
            <DataRow label="Position Size" value={formatCurrency(signal.trade_plan.position_size_usdt)} />
            <DataRow label="Risk" value={formatCurrency(signal.trade_plan.risk_usdt)} />
          </div>
          {signal.setup_description && (
            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              <p className="text-[12px] text-[var(--text-secondary)]">{signal.setup_description}</p>
            </div>
          )}
        </div>
      </TimelineStep>

      {/* Step 4: User Decision */}
      <TimelineStep
        icon={UserCheck}
        title="User Decision"
        timestamp={decision.approved_at}
        active={step4Active}
        isLast={totalSteps === 4}
      >
        <div className="space-y-1.5">
          <DataRow
            label="Decision"
            value={<StatusBadge status={decision.approval_status} size="sm" />}
          />
          {decision.approved_by && (
            <DataRow label="By" value={decision.approved_by} />
          )}
          {decision.approval_note && (
            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              <p className="text-[12px] text-[var(--text-secondary)]">{decision.approval_note}</p>
            </div>
          )}
          {decision.rejection_reason && (
            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              <p className="text-[12px] text-[var(--loss)]">{decision.rejection_reason}</p>
            </div>
          )}
        </div>
      </TimelineStep>

      {/* Step 5: Paper Execution (conditional) */}
      {hasExecution && (
        <TimelineStep
          icon={ArrowRightLeft}
          title="Paper Execution"
          timestamp={execution.entry_time}
          active={step5Active}
          isLast={totalSteps === 5}
        >
          <div className="space-y-1.5">
            <DataRow label="Status" value={<StatusBadge status={execution.status} size="sm" />} />
            <DataRow label="Actual Entry" value={formatPrice(execution.actual_entry)} />
            <DataRow label="Entry Slippage" value={formatPercent(execution.entry_slippage, 4)} />
            <DataRow label="Entry Fee" value={formatCurrency(execution.entry_fee)} />
          </div>
        </TimelineStep>
      )}

      {/* Step 6: Trade Outcome (actual, executed trades) */}
      {step6Active && execution && (
        <TimelineStep
          icon={Target}
          title="Trade Outcome"
          timestamp={execution.exit_time}
          active={step6Active}
          isLast={totalSteps === 6}
        >
          <div className="space-y-1.5">
            <DataRow label="Exit Price" value={formatPrice(execution.exit_price)} />
            <DataRow label="Exit Reason" value={execution.exit_reason ?? "--"} />
            <DataRow label="Net PnL" value={<PnlValue value={execution.net_pnl} />} />
            <DataRow label="Net PnL %" value={formatPercent(execution.net_pnl_pct)} />
            <DataRow label="Realized R" value={formatRR(execution.realized_rr)} />
            <DataRow label="Total Fees" value={formatCurrency(execution.total_fees)} />
            {execution.hold_duration_hours !== null && (
              <DataRow
                label="Hold Duration"
                value={`${formatNumber(execution.hold_duration_hours, 1)}h`}
              />
            )}
          </div>
        </TimelineStep>
      )}

      {/* Step 7: Hypothetical / Subsequent Price */}
      {step7Active && (
        <TimelineStep
          icon={Eye}
          title={isHypothetical ? "Hypothetical Outcome" : "Subsequent Price"}
          active={step7Active}
          isLast
          warning="HINDSIGHT ONLY -- This data was NOT available at decision time"
        >
          <div className="space-y-1.5">
            {isHypothetical && outcome && (
              <>
                <div className="mb-2 rounded-lg bg-[var(--caution-muted)]/20 border border-[var(--caution)]/20 px-3 py-1.5">
                  <p className="text-[11px] font-medium text-[var(--caution)]">
                    Hypothetical -- this trade was not executed
                  </p>
                </div>
                <DataRow label="Population" value={outcome.population} />
                <DataRow label="Exit Price" value={formatPrice(outcome.exit_price)} />
                <DataRow label="Exit Reason" value={outcome.exit_reason ?? "--"} />
                <DataRow label="Net PnL" value={<PnlValue value={outcome.net_pnl} />} />
                <DataRow label="R Multiple" value={formatRR(outcome.r_multiple)} />
                {outcome.market_regime && (
                  <DataRow label="Market Regime" value={outcome.market_regime} />
                )}
                {outcome.hold_duration_hours !== null && (
                  <DataRow
                    label="Hold Duration"
                    value={`${formatNumber(outcome.hold_duration_hours, 1)}h`}
                  />
                )}
              </>
            )}
            {!isHypothetical && hasSubsequent && (
              <p className="text-[12px] text-[var(--text-secondary)]">
                {subsequent_price_evolution.candles.length} subsequent candles available.
                See chart for price evolution after signal.
              </p>
            )}
            {!isHypothetical && !hasSubsequent && hasOutcome && outcome && (
              <>
                <DataRow label="Exit Price" value={formatPrice(outcome.exit_price)} />
                <DataRow label="Exit Reason" value={outcome.exit_reason ?? "--"} />
                <DataRow label="Net PnL" value={<PnlValue value={outcome.net_pnl} />} />
                <DataRow label="R Multiple" value={formatRR(outcome.r_multiple)} />
              </>
            )}
          </div>
        </TimelineStep>
      )}
    </div>
  );
}
