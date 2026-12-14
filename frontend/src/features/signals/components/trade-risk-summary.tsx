"use client";

import { cn } from "cn";
import { Card, CardContent } from "@/components/ui/card";
import { formatPrice, formatCurrency, formatRR } from "@/lib/formatters";
import type { Signal } from "@/types";

interface TradeRiskSummaryProps {
  signal: Signal;
}

function directionColor(direction: string): string {
  return direction === "LONG" ? "text-success" : "text-danger";
}

function directionBg(direction: string): string {
  return direction === "LONG" ? "bg-success/10" : "bg-danger/10";
}

interface PriceLevelProps {
  label: string;
  price: number;
  color: string;
}

function PriceLevel({ label, price, color }: PriceLevelProps) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("text-sm font-medium tabular-nums", color)}>
        {formatPrice(price)}
      </span>
    </div>
  );
}

export function TradeRiskSummary({ signal }: TradeRiskSummaryProps) {
  const isLong = signal.direction === "LONG";

  // Visual price ladder order: TP at top, entry middle, SL at bottom for LONG;
  // reversed for SHORT
  const priceLevels = isLong
    ? [
        { label: "Take Profit", price: signal.take_profit, color: "text-success" },
        { label: "Entry Price", price: signal.entry_price, color: "text-foreground" },
        { label: "Stop Loss", price: signal.stop_loss, color: "text-danger" },
      ]
    : [
        { label: "Stop Loss", price: signal.stop_loss, color: "text-danger" },
        { label: "Entry Price", price: signal.entry_price, color: "text-foreground" },
        { label: "Take Profit", price: signal.take_profit, color: "text-success" },
      ];

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Trade Plan</h3>
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
              directionColor(signal.direction),
              directionBg(signal.direction),
            )}
          >
            {signal.direction}
          </span>
        </div>

        {/* Price Ladder */}
        <div className="space-y-2 rounded-lg border border-border/50 p-3">
          {priceLevels.map((level) => (
            <PriceLevel key={level.label} {...level} />
          ))}
        </div>

        {/* Position Details */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-muted-foreground">Position Size</p>
            <p className="text-sm font-medium tabular-nums">
              {formatCurrency(signal.position_size_usdt)}
            </p>
            <p className="text-[0.6875rem] text-muted-foreground tabular-nums">
              {signal.position_size_qty} qty
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Risk Amount</p>
            <p className="text-sm font-medium tabular-nums text-danger">
              {formatCurrency(signal.risk_usdt)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Planned R:R</p>
            <p className="text-sm font-medium tabular-nums">
              {formatRR(signal.planned_rr)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
