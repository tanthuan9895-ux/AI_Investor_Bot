"use client";

import { cn } from "cn";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
  if (rsi === null) return "text-muted-foreground";
  if (rsi >= 70) return "text-danger";
  if (rsi <= 30) return "text-success";
  return "text-foreground";
}

function getRsiLabel(rsi: number | null): string {
  if (rsi === null) return "--";
  if (rsi >= 70) return "Overbought";
  if (rsi <= 30) return "Oversold";
  return "Neutral";
}

function getMacdColor(histogram: number | null): string {
  if (histogram === null) return "text-muted-foreground";
  return histogram >= 0 ? "text-success" : "text-danger";
}

function RsiGauge({ value }: { value: number | null }) {
  const pct = value !== null ? Math.min(100, Math.max(0, value)) : 50;
  return (
    <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
      {/* Overbought zone */}
      <div className="absolute right-0 top-0 h-full w-[30%] bg-danger/20" />
      {/* Oversold zone */}
      <div className="absolute left-0 top-0 h-full w-[30%] bg-success/20" />
      {/* Needle */}
      {value !== null && (
        <div
          className="absolute top-0 h-full w-1 rounded-full bg-foreground"
          style={{ left: `${pct}%`, transform: "translateX(-50%)" }}
        />
      )}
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
      <Card className={className}>
        <CardContent>
          <EmptyState
            icon={Activity}
            title="No indicator data"
            description={`No technical indicators available for ${symbol} yet.`}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <h3 className="text-sm font-semibold text-foreground">
          Technical Indicators
        </h3>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* EMAs */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Moving Averages
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-blue-400" />
                  EMA 20
                </span>
                <span className="text-xs font-medium text-foreground">
                  {formatPrice(indicator.ema_20)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-yellow-400" />
                  EMA 50
                </span>
                <span className="text-xs font-medium text-foreground">
                  {formatPrice(indicator.ema_50)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-purple-400" />
                  EMA 200
                </span>
                <span className="text-xs font-medium text-foreground">
                  {formatPrice(indicator.ema_200)}
                </span>
              </div>
            </div>
          </div>

          {/* RSI */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              RSI (14)
            </p>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span
                  className={cn("text-lg font-semibold", getRsiColor(indicator.rsi_14))}
                >
                  {indicator.rsi_14 !== null
                    ? formatNumber(indicator.rsi_14, 1)
                    : "--"}
                </span>
                <span
                  className={cn(
                    "text-xs font-medium",
                    getRsiColor(indicator.rsi_14),
                  )}
                >
                  {getRsiLabel(indicator.rsi_14)}
                </span>
              </div>
              <RsiGauge value={indicator.rsi_14} />
            </div>
          </div>

          {/* MACD */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              MACD
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Line</span>
                <span className="text-xs font-medium text-foreground">
                  {indicator.macd_line !== null
                    ? formatNumber(indicator.macd_line, 2)
                    : "--"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Signal</span>
                <span className="text-xs font-medium text-foreground">
                  {indicator.macd_signal !== null
                    ? formatNumber(indicator.macd_signal, 2)
                    : "--"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Histogram</span>
                <span
                  className={cn(
                    "text-xs font-medium",
                    getMacdColor(indicator.macd_histogram),
                  )}
                >
                  {indicator.macd_histogram !== null
                    ? formatNumber(indicator.macd_histogram, 2)
                    : "--"}
                </span>
              </div>
            </div>
          </div>

          {/* ATR */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              ATR (14)
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Value</span>
                <span className="text-xs font-medium text-foreground">
                  {formatPrice(indicator.atr_14)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">ATR %</span>
                <span className="text-xs font-medium text-foreground">
                  {indicator.atr_percent !== null
                    ? `${formatNumber(indicator.atr_percent, 2)}%`
                    : "--"}
                </span>
              </div>
            </div>
          </div>

          {/* Volume Ratio */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Volume Ratio
            </p>
            <div className="flex items-baseline gap-1">
              <span
                className={cn(
                  "text-lg font-semibold",
                  indicator.volume_ratio !== null && indicator.volume_ratio >= 1.5
                    ? "text-success"
                    : indicator.volume_ratio !== null && indicator.volume_ratio <= 0.5
                      ? "text-danger"
                      : "text-foreground",
                )}
              >
                {indicator.volume_ratio !== null
                  ? formatNumber(indicator.volume_ratio, 2)
                  : "--"}
              </span>
              <span className="text-xs text-muted-foreground">x avg</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
