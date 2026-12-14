"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";
import { formatPrice, formatNumber, formatDateTime } from "@/lib/formatters";
import type { ReplayFeatureSnapshot, ReplayTimeframeIndicators } from "@/types/replay";

// ---------------------------------------------------------------------------
// Indicator column for one timeframe
// ---------------------------------------------------------------------------

interface IndicatorColumnProps {
  label: string;
  indicators: ReplayTimeframeIndicators;
}

function DataCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums text-foreground">{value}</span>
    </div>
  );
}

function IndicatorColumn({ label, indicators }: IndicatorColumnProps) {
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </h4>
      <div className="space-y-1.5">
        <DataCell label="Close" value={formatPrice(indicators.close)} />
        <DataCell label="EMA 20" value={formatPrice(indicators.ema_20)} />
        <DataCell label="EMA 50" value={formatPrice(indicators.ema_50)} />
        {indicators.ema_200 !== undefined && (
          <DataCell label="EMA 200" value={formatPrice(indicators.ema_200)} />
        )}
        <DataCell label="RSI" value={formatNumber(indicators.rsi, 1)} />
        <DataCell label="ATR" value={formatPrice(indicators.atr)} />
        {indicators.macd_hist !== undefined && (
          <DataCell label="MACD Hist" value={formatNumber(indicators.macd_hist, 4)} />
        )}
        {indicators.volume_ratio !== undefined && (
          <DataCell label="Vol Ratio" value={formatNumber(indicators.volume_ratio, 2)} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface ReplayFeaturePanelProps {
  snapshot: ReplayFeatureSnapshot;
  className?: string;
}

export function ReplayFeaturePanel({ snapshot, className }: ReplayFeaturePanelProps) {
  return (
    <Card className={className}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm">Feature Snapshot</CardTitle>
          <StatusBadge status={snapshot.market_regime} size="sm" />
        </div>
        <p className="text-[0.6875rem] text-muted-foreground">
          Indicators as known at {formatDateTime(snapshot.snapshot_time)}
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-6">
          <IndicatorColumn label="1D" indicators={snapshot.d1} />
          <IndicatorColumn label="4H" indicators={snapshot.h4} />
          <IndicatorColumn label="1H" indicators={snapshot.h1} />
        </div>
      </CardContent>
    </Card>
  );
}
