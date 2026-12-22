"use client";

import type { ReactNode } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import type { Tone } from "../lib/explain";

const S = ICON_STROKE;

export function Card({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section className={`fx-card ${className}`} aria-label={label}>{children}</section>;
}

export function Failed({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 py-6 text-[13px] fx-muted-2" role="alert">
      <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được {what}</span>
      <span className="fx-caption">Có thể máy chủ đang khởi động lại hoặc mất kết nối.</span>
      <button type="button" className="fx-select" onClick={retry}>Thử lại</button>
    </div>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-1 rounded-[18px] px-6 text-center"
      style={{ background: "rgba(255,255,255,0.02)" }}>
      <div className="text-[14px]">{title}</div>
      {text && <div className="max-w-[420px] text-[12px] leading-relaxed fx-muted">{text}</div>}
    </div>
  );
}

export const TONE_CLS: Record<Tone, string> = { gain: "c-gain", loss: "c-loss", warn: "c-warn", neutral: "fx-muted-2" };
const TONE_ICON: Record<Tone, LucideIcon> = { gain: ArrowUpRight, loss: ArrowDownRight, warn: AlertTriangle, neutral: Minus };

export function ToneIcon({ tone, size = 14 }: { tone: Tone; size?: number }) {
  const Icon = TONE_ICON[tone];
  return <Icon size={size} strokeWidth={S} className={TONE_CLS[tone]} aria-hidden="true" />;
}
