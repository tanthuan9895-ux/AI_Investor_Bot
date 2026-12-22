"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronRight, X } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { chipClass, MIN_SAMPLE, type Tone } from "../lib/labels";

const S = ICON_STROKE;

/** v2 card shell (same pattern as features/overview/dashboard.tsx). */
export function Card({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return <section className={`fx-card ${className}`} aria-label={label}>{children}</section>;
}

export function CardHead({ title, lg, children }: { title: ReactNode; lg?: boolean; children?: ReactNode }) {
  return (
    <div className="fx-card-head flex-wrap">
      <h2 className={`fx-card-title ${lg ? "lg" : ""}`}>{title}</h2>
      {children}
    </div>
  );
}

export function Failed({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2 py-6 text-[13px] fx-muted-2" role="alert">
      <span className="inline-flex items-center gap-2 c-loss"><AlertTriangle size={14} strokeWidth={S} />Không tải được {what}</span>
      <button type="button" className="fx-select" onClick={retry}>Thử lại</button>
    </div>
  );
}

export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex h-full min-h-[140px] flex-col items-center justify-center gap-1 rounded-[18px] px-6 py-6 text-center"
      style={{ background: "rgba(255,255,255,0.02)" }}>
      <div className="text-[14px]">{title}</div>
      {text && <div className="max-w-[460px] text-[12px] leading-relaxed fx-muted">{text}</div>}
      {children}
    </div>
  );
}

export function Rows({ n = 4, h = 44 }: { n?: number; h?: number }) {
  return (
    <div className="mt-4 space-y-3" role="status" aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: n }, (_, i) => <Skeleton key={i} className="w-full rounded-[12px]" style={{ height: h }} />)}
    </div>
  );
}

export const Dash = () => <span className="fx-muted">—</span>;

export function Chip({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return <span className={chipClass(tone)} title={title}>{children}</span>;
}

/** Warning shown next to ratios computed on few trades. */
export function SampleWarn({ trades, short, unit = "lệnh" }: { trades: number | null | undefined; short?: boolean; unit?: string }) {
  if (trades == null || trades >= MIN_SAMPLE) return null;
  return (
    <span className="inline-flex items-center gap-1 c-warn text-[12px]" title={`Dưới ${MIN_SAMPLE} ${unit}: tỉ lệ và Profit Factor chưa đáng tin`}>
      <AlertTriangle size={12} strokeWidth={S} />{short ? `< ${MIN_SAMPLE} ${unit}` : `Mẫu nhỏ: ${trades} ${unit} (cần ${MIN_SAMPLE})`}
    </span>
  );
}

export function Meters({ items }: { items: { label: string; value: string; fill: number; hint?: string }[] }) {
  return (
    <div className="fx-meters" aria-label="Tóm tắt nhanh">
      {items.map((m, i) => (
        <div key={m.label} className="contents">
          {i > 0 && <div className="fx-meter-sep" />}
          <div className="fx-meter" title={m.hint}>
            <div className="fx-meter-top"><span>{m.label}</span><span className="num">{m.value}</span></div>
            <div className="fx-meter-track"><div className="fx-meter-fill" style={{ width: `${Math.max(0, Math.min(100, m.fill))}%` }} /></div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options, label, small = true }: {
  value: T; onChange: (v: T) => void; options: readonly { value: T; label: string }[]; label: string; small?: boolean;
}) {
  return (
    <div className={`fx-seg ${small ? "sm" : ""}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} data-active={value === o.value}
          onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Pass/fail criteria list (experiments prototype). */
export function Criteria({ items }: { items: { label: string; pass: boolean; value: string; required: string }[] }) {
  return (
    <div className="fx-criteria" role="list" aria-label="Điều kiện đánh giá">
      {items.map((c, i) => (
        <div key={`${c.label}-${i}`} className="fx-criterion" role="listitem">
          <span role="img" className={`fx-check ${c.pass ? "pass" : "fail"}`} aria-label={c.pass ? "Đạt" : "Không đạt"}>
            {c.pass ? <Check size={13} strokeWidth={2.25} /> : <X size={13} strokeWidth={2.25} />}
          </span>
          <span className={c.pass ? "fx-muted-2" : undefined}>{c.label}</span>
          <span className="val num">
            <span className={c.pass ? undefined : "c-loss"}>{c.value}</span>
            <span className="req">cần {c.required}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Collapsible block (limitations, original text, raw report). */
export function Disclosure({ label, children, defaultOpen = false }: { label: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button type="button" className="inline-flex items-center gap-1 text-[12px] fx-muted hover:text-[var(--fx-fg)]"
        aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? <ChevronDown size={14} strokeWidth={S} /> : <ChevronRight size={14} strokeWidth={S} />}{label}
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}

export function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5 text-[12px] leading-relaxed fx-muted-2">
      {items.map((x, i) => <li key={i} className="flex gap-2"><span className="fx-muted">•</span><span>{x}</span></li>)}
    </ul>
  );
}
