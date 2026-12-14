"use client";

import { StatusBadge } from "@/components/common/status-badge";
import { formatPrice, formatCurrency, formatRR } from "@/lib/formatters";
import type { Signal } from "@/types";

interface TradeRiskSummaryProps {
  signal: Signal;
}

export function TradeRiskSummary({ signal }: TradeRiskSummaryProps) {
  return (
    <div className="glass-panel p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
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
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Entry
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-[var(--text-primary)]">
            {formatPrice(signal.entry_price)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Stop Loss
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-[var(--loss)]">
            {formatPrice(signal.stop_loss)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Take Profit
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-[var(--profit)]">
            {formatPrice(signal.take_profit)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Planned R:R
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-[var(--text-primary)]">
            {formatRR(signal.planned_rr)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Position Size
          </span>
          <div className="text-right">
            <span className="font-mono text-[15px] font-medium tabular-nums text-[var(--text-primary)]">
              {formatCurrency(signal.position_size_usdt)}
            </span>
            <span className="ml-1.5 font-mono text-[11px] tabular-nums text-[var(--text-tertiary)]">
              {signal.position_size_qty} qty
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
            Risk Amount
          </span>
          <span className="font-mono text-[15px] font-medium tabular-nums text-[var(--loss)]">
            {formatCurrency(signal.risk_usdt)}
          </span>
        </div>
      </div>
    </div>
  );
}
