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
  if (rsi === null) return "text-tm";
  if (rsi >= 70) return "text-negative";
  if (rsi <= 30) return "text-positive";
  return "text-tp";
}

function getMacdColor(histogram: number | null): string {
  if (histogram === null) return "text-tm";
  return histogram >= 0 ? "text-positive" : "text-negative";
}

function MacdBar({ value }: { value: number | null }) {
  if (value === null) return null;
  const isPositive = value >= 0;
  const maxWidth = 48;
  const absVal = Math.abs(value);
  // Clamp to a reasonable width — normalize loosely
  const width = Math.min(maxWidth, Math.max(4, absVal * 4));

  return (
    <div className="flex items-center gap-1.5 mt-0.5">
      <div
        className={cn(
          "h-2 rounded-sm",
          isPositive ? "bg-positive/60" : "bg-negative/60"
        )}
        style={{ width: `${width}px` }}
      />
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
      <div
        className={cn(
          "bg-surface-1 border border-subtle rounded-lg p-4",
          className
        )}
      >
        <EmptyState
          icon={Activity}
          title="No indicator data"
          description={`No technical indicators available for ${symbol} yet.`}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "bg-surface-1 border border-subtle rounded-lg p-4",
        className
      )}
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {/* EMA */}
        <div>
          <span className="text-[10px] font-medium uppercase tracking-wider text-tt block mb-1.5">
            EMA
          </span>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">20</span>
              <span className="font-mono text-caption text-tp tabular-nums">
                {formatPrice(indicator.ema_20)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">50</span>
              <span className="font-mono text-caption text-tp tabular-nums">
                {formatPrice(indicator.ema_50)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">200</span>
              <span className="font-mono text-caption text-tp tabular-nums">
                {formatPrice(indicator.ema_200)}
              </span>
            </div>
          </div>
        </div>

        {/* RSI */}
        <div>
          <span className="text-[10px] font-medium uppercase tracking-wider text-tt block mb-1.5">
            RSI (14)
          </span>
          <span
            className={cn(
              "font-mono text-caption font-medium tabular-nums",
              getRsiColor(indicator.rsi_14)
            )}
          >
            {indicator.rsi_14 !== null
              ? formatNumber(indicator.rsi_14, 1)
              : "--"}
          </span>
        </div>

        {/* MACD */}
        <div>
          <span className="text-[10px] font-medium uppercase tracking-wider text-tt block mb-1.5">
            MACD
          </span>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">Line</span>
              <span className="font-mono text-caption text-tp tabular-nums">
                {indicator.macd_line !== null
                  ? formatNumber(indicator.macd_line, 2)
                  : "--"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">Sig</span>
              <span className="font-mono text-caption text-tp tabular-nums">
                {indicator.macd_signal !== null
                  ? formatNumber(indicator.macd_signal, 2)
                  : "--"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">Hist</span>
              <span
                className={cn(
                  "font-mono text-caption font-medium tabular-nums",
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
        </div>

        {/* ATR */}
        <div>
          <span className="text-[10px] font-medium uppercase tracking-wider text-tt block mb-1.5">
            ATR (14)
          </span>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">Val</span>
              <span className="font-mono text-caption text-tp tabular-nums">
                {formatPrice(indicator.atr_14)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-tm">%</span>
              <span className="font-mono text-caption text-tp tabular-nums">
                {indicator.atr_percent !== null
                  ? `${formatNumber(indicator.atr_percent, 2)}%`
                  : "--"}
              </span>
            </div>
          </div>
        </div>

        {/* Volume */}
        <div>
          <span className="text-[10px] font-medium uppercase tracking-wider text-tt block mb-1.5">
            VOLUME
          </span>
          <span
            className={cn(
              "font-mono text-caption font-medium tabular-nums",
              indicator.volume_ratio !== null && indicator.volume_ratio >= 1.5
                ? "text-positive"
                : indicator.volume_ratio !== null &&
                    indicator.volume_ratio <= 0.5
                  ? "text-negative"
                  : "text-tp"
            )}
          >
            {indicator.volume_ratio !== null
              ? `${formatNumber(indicator.volume_ratio, 2)}x`
              : "--"}
          </span>
        </div>
      </div>
    </div>
  );
}
