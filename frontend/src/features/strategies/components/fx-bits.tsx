"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Check, Minus, X } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";

const S = ICON_STROKE;

/** v2 card shell. */
export function Card({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section className={`fx-card ${className}`} aria-label={label}>{children}</section>;
}

/** Inline load error with a Vietnamese message and retry. */
export function Failed({ what, retry, message }: { what: string; retry: () => void; message?: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 py-6 text-[13px] fx-muted-2">
      <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được {what}</span>
      {message && <span className="fx-caption">{message}</span>}
      <button type="button" className="fx-select" onClick={retry}>Thử lại</button>
    </div>
  );
}

/** Quiet empty state inside a card. */
export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[140px] flex-col items-center justify-center gap-1 rounded-[18px] px-6 py-6 text-center"
      style={{ background: "rgba(255,255,255,0.02)" }}>
      <div className="text-[14px]">{title}</div>
      {text && <div className="max-w-[460px] text-[12px] leading-relaxed fx-muted">{text}</div>}
      {children}
    </div>
  );
}

export type CheckState = "pass" | "fail" | "open";

/** One row of an fx-criteria list: icon, label (+ reason), actual value and the requirement. */
export function Criterion({ state, label, reason, value, required }: {
  state: CheckState; label: ReactNode; reason?: ReactNode; value?: ReactNode; required?: ReactNode;
}) {
  const aria = state === "pass" ? "Đạt" : state === "fail" ? "Không đạt" : "Chưa đủ dữ liệu";
  return (
    <div className="fx-criterion" role="listitem">
      {state === "open" ? (
        <span role="img" className="fx-check c-warn" style={{ background: "rgba(251,191,36,0.12)" }} aria-label={aria} title={aria}>
          <Minus size={13} strokeWidth={2.25} />
        </span>
      ) : (
        <span role="img" className={`fx-check ${state}`} aria-label={aria} title={aria}>
          {state === "pass" ? <Check size={13} strokeWidth={2.25} /> : <X size={13} strokeWidth={2.25} />}
        </span>
      )}
      <span className="min-w-0">
        <span className={state === "pass" ? "fx-muted-2" : undefined}>{label}</span>
        {reason && <span className="block fx-caption mt-0.5 break-words">{reason}</span>}
      </span>
      {(value !== undefined || required !== undefined) && (
        <span className="val num">
          <span className={state === "fail" ? "c-loss" : state === "open" ? "c-warn" : undefined}>{value ?? "—"}</span>
          {required !== undefined && <span className="req">{required}</span>}
        </span>
      )}
    </div>
  );
}

/** Rounded axis ticks that always include zero (same rule as the overview charts). */
export function niceTicks(values: number[], count = 4, includeZero = true): number[] {
  if (!values.length) return [0];
  const lo = includeZero ? Math.min(0, ...values) : Math.min(...values);
  const hi = includeZero ? Math.max(0, ...values) : Math.max(...values);
  const raw = (hi - lo || Math.abs(hi) * 0.01 || 1) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= Math.ceil(hi / step) * step + step / 1e6; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
