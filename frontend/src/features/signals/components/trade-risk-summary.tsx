"use client";

import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/common/status-badge";
import { formatPrice, formatCurrency, formatRR } from "@/lib/formatters";
import type { Signal } from "@/types";

interface TradeRiskSummaryProps {
  signal: Signal;
}

export function TradeRiskSummary({ signal }: TradeRiskSummaryProps) {
  return (
    <div className="rounded-lg border border-subtle bg-surface-1 p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-tt">
          Trade Plan
        </span>
        <StatusBadge
          status={signal.direction}
          size="sm"
        />
      </div>

      {/* Dense key-value grid */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
            Entry
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-tp">
            {formatPrice(signal.entry_price)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
            Stop Loss
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-negative">
            {formatPrice(signal.stop_loss)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
            Take Profit
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-positive">
            {formatPrice(signal.take_profit)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
            Planned R:R
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-tp">
            {formatRR(signal.planned_rr)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
            Position Size
          </span>
          <div className="text-right">
            <span className="font-mono text-[15px] font-medium tabular-nums text-tp">
              {formatCurrency(signal.position_size_usdt)}
            </span>
            <span className="ml-1.5 font-mono text-[11px] tabular-nums text-tt">
              {signal.position_size_qty} qty
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-tt">
            Risk Amount
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-negative">
            {formatCurrency(signal.risk_usdt)}
          </span>
        </div>
      </div>
    </div>
  );
}
