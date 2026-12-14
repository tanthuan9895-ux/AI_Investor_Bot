"use client";

import { cn } from "cn";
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
import { Card, CardContent } from "@/components/ui/card";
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
            active ? "bg-primary/40" : "bg-foreground/10",
          )}
        />
      )}

      {/* Icon circle */}
      <div
        className={cn(
          "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full",
          active
            ? "bg-primary/15 text-primary"
            : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-4" />
      </div>

      {/* Content */}
      <div className="flex-1 pb-8">
        <div className="flex items-center gap-2">
          <h4
            className={cn(
              "text-sm font-semibold",
              active ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {title}
          </h4>
          {timestamp && (
            <span className="text-[0.6875rem] text-muted-foreground">
              {formatDateTime(timestamp)}
            </span>
          )}
        </div>

        {warning && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
            <p className="text-xs font-medium text-warning">{warning}</p>
          </div>
        )}

        <Card size="sm" className={cn("mt-2", !active && "opacity-60")}>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Data-display helpers
// ---------------------------------------------------------------------------

function DataRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums text-foreground">{value}</span>
    </div>
  );
}

function PnlValue({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span>--</span>;
  const isPositive = value >= 0;
  return (
    <span className={cn(isPositive ? "text-success" : "text-danger")}>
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
  const step1Active = true; // always have signal time
  const step2Active = !!feature_snapshot;
  const step3Active = true; // always have signal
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
                  <p className="mb-1 text-[0.6875rem] font-semibold uppercase text-muted-foreground">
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
            <p className="text-[0.625rem] text-muted-foreground italic">
              Indicators as known at {formatDateTime(feature_snapshot.snapshot_time)}
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No feature snapshot available</p>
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
          <div className="mt-2 border-t border-foreground/5 pt-2">
            <DataRow label="Entry" value={formatPrice(signal.trade_plan.entry_price)} />
            <DataRow label="Stop Loss" value={formatPrice(signal.trade_plan.stop_loss)} />
            <DataRow label="Take Profit" value={formatPrice(signal.trade_plan.take_profit)} />
            <DataRow label="Planned R:R" value={formatRR(signal.trade_plan.planned_rr)} />
            <DataRow label="Position Size" value={formatCurrency(signal.trade_plan.position_size_usdt)} />
            <DataRow label="Risk" value={formatCurrency(signal.trade_plan.risk_usdt)} />
          </div>
          {signal.setup_description && (
            <div className="mt-2 border-t border-foreground/5 pt-2">
              <p className="text-xs text-muted-foreground">{signal.setup_description}</p>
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
            <div className="mt-2 border-t border-foreground/5 pt-2">
              <p className="text-xs text-muted-foreground">{decision.approval_note}</p>
            </div>
          )}
          {decision.rejection_reason && (
            <div className="mt-2 border-t border-foreground/5 pt-2">
              <p className="text-xs text-danger">{decision.rejection_reason}</p>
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
          warning="HINDSIGHT ONLY — This data was NOT available at decision time"
        >
          <div className="space-y-1.5">
            {isHypothetical && outcome && (
              <>
                <div className="mb-2 rounded bg-warning/10 px-2 py-1">
                  <p className="text-[0.6875rem] font-medium text-warning">
                    Hypothetical — this trade was not executed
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
              <p className="text-xs text-muted-foreground">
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
