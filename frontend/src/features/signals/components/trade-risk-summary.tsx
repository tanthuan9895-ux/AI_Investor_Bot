"use client";

import { cn } from "cn";
import { formatPrice, formatCurrency, formatRR } from "@/lib/formatters";
import type { Signal } from "@/types";

interface TradeRiskSummaryProps {
  signal: Signal;
}

function directionColor(direction: string): string {
  return direction === "LONG" ? "text-success" : "text-danger";
}

function directionBg(direction: string): string {
  return direction === "LONG" ? "bg-success/8" : "bg-danger/8";
}

export function TradeRiskSummary({ signal }: TradeRiskSummaryProps) {
  return (
    <div className="rounded border border-border/50 bg-surface p-3 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          Trade Plan
        </span>
        <span
          className={cn(
            "rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide",
            directionColor(signal.direction),
            directionBg(signal.direction),
          )}
        >
          {signal.direction}
        </span>
      </div>

      {/* Dense key-value grid */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Entry
          </span>
          <span className="font-mono text-caption font-medium tabular-nums text-foreground">
            {formatPrice(signal.entry_price)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Stop Loss
          </span>
          <span className="font-mono text-caption font-medium tabular-nums text-danger">
            {formatPrice(signal.stop_loss)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Take Profit
          </span>
          <span className="font-mono text-caption font-medium tabular-nums text-success">
            {formatPrice(signal.take_profit)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Planned R:R
          </span>
          <span className="font-mono text-caption font-medium tabular-nums text-foreground">
            {formatRR(signal.planned_rr)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Position Size
          </span>
          <div className="text-right">
            <span className="font-mono text-caption font-medium tabular-nums text-foreground">
              {formatCurrency(signal.position_size_usdt)}
            </span>
            <span className="ml-1.5 font-mono text-[10px] tabular-nums text-muted-foreground">
              {signal.position_size_qty} qty
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Risk Amount
          </span>
          <span className="font-mono text-caption font-medium tabular-nums text-danger">
            {formatCurrency(signal.risk_usdt)}
          </span>
        </div>
      </div>
    </div>
  );
}
