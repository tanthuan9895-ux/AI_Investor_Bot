"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { coinBase, pairLabel } from "@/lib/trading-labels";

/** v2 card shell (same pattern as features/overview/dashboard.tsx). */
export function Card({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section className={`fx-card ${className}`} aria-label={label}>{children}</section>;
}

export function Failed({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 py-6 text-[13px] fx-muted-2" role="alert">
      <span className="inline-flex items-center gap-2 c-loss">
        <AlertTriangle size={14} strokeWidth={ICON_STROKE} />Không tải được {what}
      </span>
      <button type="button" className="fx-select" onClick={retry}>Thử lại</button>
    </div>
  );
}

export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-1 rounded-[18px] px-6 text-center"
      style={{ background: "rgba(255,255,255,0.02)" }}>
      <div className="text-[14px]">{title}</div>
      {text && <div className="max-w-[440px] text-[12px] leading-relaxed fx-muted">{text}</div>}
      {children}
    </div>
  );
}

/** Coin lettermark + "BTC/USDT". */
export function CoinCell({ symbol, sub }: { symbol: string; sub?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="fx-coin-mark">{coinBase(symbol)}</span>
      <div className="min-w-0">
        <div className="whitespace-nowrap">{pairLabel(symbol)}</div>
        {sub && <div className="fx-caption">{sub}</div>}
      </div>
    </div>
  );
}

/** Dash for a missing value inside a table cell. */
export const Dash = () => <span className="fx-muted">—</span>;
