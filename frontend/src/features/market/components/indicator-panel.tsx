"use client";

import { cn } from "@/lib/utils";
import { SkeletonCard } from "@/components/common/loading-skeleton";
import { EmptyState } from "@/components/common/empty-state";
import { Activity } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatters";
import type { IndicatorData } from "@/types";

interface IndicatorPanelProps {
  indicator: IndicatorData | undefined;
  isLoading: boolean;
  symbol: string;
  className?: string;
}

function getRsiColor(rsi: number | null): string {
  if (rsi === null) return "text-[var(--text-muted)]";
  if (rsi >= 70) return "text-[var(--loss)]";
  if (rsi <= 30) return "text-[var(--profit)]";
  return "text-[var(--text-primary)]";
}

function getRsiLabel(rsi: number | null): string | null {
  if (rsi === null) return null;
  if (rsi >= 70) return "Overbought";
  if (rsi <= 30) return "Oversold";
  return "Neutral";
}

function getMacdColor(histogram: number | null): string {
  if (histogram === null) return "text-[var(--text-muted)]";
  return histogram >= 0 ? "text-[var(--profit)]" : "text-[var(--loss)]";
}

function MacdBar({ value }: { value: number | null }) {
  if (value === null) return null;
  const isPositive = value >= 0;
  const maxWidth = 48;
  const absVal = Math.abs(value);
  const width = Math.min(maxWidth, Math.max(4, absVal * 4));

  return (
    <div className="flex items-center gap-1.5 mt-1">
      <div
        className={cn(
          "h-2.5 rounded-sm",
          isPositive ? "bg-[var(--profit)]" : "bg-[var(--loss)]"
        )}
        style={{ width: `${width}px`, opacity: 0.6 }}
      />
    </div>
  );
}

/* Individual indicator cell */
function IndicatorCell({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="p-3 rounded-lg bg-[var(--bg-deepest)]/40">
      <span className="label-text block mb-2">{label}</span>
      {children}
    </div>
  );
}

export function IndicatorPanel({
  indicator,
  isLoading,
  symbol,
  className,
}: IndicatorPanelProps) {
  if (isLoading) {
    return <SkeletonCard className={className} />;
  }

  if (!indicator) {
    return (
      <div className={cn("glass-panel p-5", className)}>
        <EmptyState
          icon={Activity}
          title="No indicator data"
          description={`No technical indicators available for ${symbol} yet.`}
        />
      </div>
    );
  }

  const rsiLabel = getRsiLabel(indicator.rsi_14);

  return (
    <div className={cn("glass-panel p-5", className)}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {/* EMA */}
        <IndicatorCell label="EMA">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">20</span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums">
                {formatPrice(indicator.ema_20)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">50</span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums">
                {formatPrice(indicator.ema_50)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">200</span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums">
                {formatPrice(indicator.ema_200)}
              </span>
            </div>
          </div>
        </IndicatorCell>

        {/* RSI */}
        <IndicatorCell label="RSI (14)">
          <span
            className={cn(
              "font-mono text-fin-value tabular-nums block",
              getRsiColor(indicator.rsi_14)
            )}
          >
            {indicator.rsi_14 !== null
              ? formatNumber(indicator.rsi_14, 1)
              : "--"}
          </span>
          {rsiLabel && (
            <span
              className={cn(
                "text-[10px] font-medium mt-1 block",
                getRsiColor(indicator.rsi_14)
              )}
              style={{ opacity: 0.7 }}
            >
              {rsiLabel}
            </span>
          )}
        </IndicatorCell>

        {/* MACD */}
        <IndicatorCell label="MACD">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">Line</span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums">
                {indicator.macd_line !== null
                  ? formatNumber(indicator.macd_line, 2)
                  : "--"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">Sig</span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums">
                {indicator.macd_signal !== null
                  ? formatNumber(indicator.macd_signal, 2)
                  : "--"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">Hist</span>
              <span
                className={cn(
                  "font-mono text-caption font-semibold tabular-nums",
                  getMacdColor(indicator.macd_histogram)
                )}
              >
                {indicator.macd_histogram !== null
                  ? formatNumber(indicator.macd_histogram, 2)
                  : "--"}
              </span>
            </div>
            <MacdBar value={indicator.macd_histogram} />
          </div>
        </IndicatorCell>

        {/* ATR */}
        <IndicatorCell label="ATR (14)">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">Val</span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums">
                {formatPrice(indicator.atr_14)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[var(--text-muted)]">%</span>
              <span className="font-mono text-caption text-[var(--text-primary)] tabular-nums">
                {indicator.atr_percent !== null
                  ? `${formatNumber(indicator.atr_percent, 2)}%`
                  : "--"}
              </span>
            </div>
          </div>
        </IndicatorCell>

        {/* Volume */}
        <IndicatorCell label="Volume">
          <span
            className={cn(
              "font-mono text-fin-value tabular-nums block",
              indicator.volume_ratio !== null && indicator.volume_ratio >= 1.5
                ? "text-[var(--profit)]"
                : indicator.volume_ratio !== null &&
                    indicator.volume_ratio <= 0.5
                  ? "text-[var(--loss)]"
                  : "text-[var(--text-primary)]"
            )}
          >
            {indicator.volume_ratio !== null
              ? `${formatNumber(indicator.volume_ratio, 2)}x`
              : "--"}
          </span>
          <span className="text-[10px] text-[var(--text-muted)] mt-1 block">
            vs 20-bar avg
          </span>
        </IndicatorCell>
      </div>
    </div>
  );
}
