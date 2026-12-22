"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Check, Clock, Info, X, type LucideIcon } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import type { Check as CheckKind } from "../lib/describe";

const S = ICON_STROKE;

export function Card({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section className={`fx-card ${className}`} aria-label={label}>{children}</section>;
}

export function Failed({ what, retry, detail }: { what: string; retry: () => void; detail?: string }) {
  return (
    <div className="flex flex-col items-start gap-2 py-6 text-[13px] fx-muted-2" role="alert">
      <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được {what}</span>
      <span className="fx-caption">{detail ?? "Có thể máy chủ đang khởi động lại hoặc mất kết nối."}</span>
      <button type="button" className="fx-select" onClick={retry}>Thử lại</button>
    </div>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-1 rounded-[18px] px-6 text-center"
      style={{ background: "rgba(255,255,255,0.02)" }}>
      <div className="text-[14px]">{title}</div>
      {text && <div className="max-w-[440px] text-[12px] leading-relaxed fx-muted">{text}</div>}
    </div>
  );
}

const CHECK_ICON: Record<CheckKind, LucideIcon> = { pass: Check, fail: X, wait: Clock, info: Info };
const CHECK_CLS: Record<CheckKind, string> = { pass: "pass", fail: "fail", wait: "c-warn", info: "fx-muted-2" };
const CHECK_TEXT: Record<CheckKind, string> = { pass: "Đạt", fail: "Không đạt", wait: "Đang chờ", info: "Thông tin" };

/** Round pass / fail / waiting / info marker (fx-check). */
export function CheckMark({ kind }: { kind: CheckKind }) {
  const Icon = CHECK_ICON[kind];
  const soft = kind === "wait" || kind === "info";
  return (
    <span className={`fx-check ${CHECK_CLS[kind]}`} style={soft ? { background: "rgba(255,255,255,0.05)" } : undefined}
      role="img" aria-label={CHECK_TEXT[kind]}>
      <Icon size={13} strokeWidth={2} />
    </span>
  );
}

/** Amber-edged panel for data the bot did NOT have at decision time. */
export function HindsightBox({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[18px] p-4 ${className}`}
      style={{ background: "rgba(251,191,36,0.04)", boxShadow: "inset 0 0 0 1px rgba(251,191,36,0.16)" }}>
      {children}
    </div>
  );
}
