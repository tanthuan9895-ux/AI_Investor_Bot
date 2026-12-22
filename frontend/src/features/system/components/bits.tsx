"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, ArrowRight, CircleCheck, CircleDashed, CircleX, type LucideIcon } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";

const S = ICON_STROKE;

export type StatusTone = "gain" | "loss" | "warn" | "muted";

const ICON: Record<StatusTone, LucideIcon> = { gain: CircleCheck, loss: CircleX, warn: AlertTriangle, muted: CircleDashed };
const CLS: Record<StatusTone, string> = { gain: "c-gain", loss: "c-loss", warn: "c-warn", muted: "fx-muted" };

/** Status text with an icon, never colour alone. */
export function Status({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  const I = ICON[tone];
  return <span className={`fx-status whitespace-nowrap ${CLS[tone]}`}><I size={14} strokeWidth={S} />{children}</span>;
}

/** One service / check row: icon, label + detail, status on the right. */
export function CheckRow({ icon: Icon, label, detail, tone, status }: {
  icon: LucideIcon; label: string; detail?: ReactNode; tone: StatusTone; status: string;
}) {
  return (
    <div className="flex items-center gap-3 border-t py-3 first:border-t-0" style={{ borderColor: "var(--fx-line)" }}>
      <span className="fx-row-icon dim"><Icon size={16} strokeWidth={S} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px]">{label}</div>
        {detail && <div className="fx-caption">{detail}</div>}
      </div>
      <Status tone={tone}>{status}</Status>
    </div>
  );
}

export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="fx-select">{children} <ArrowRight size={12} strokeWidth={S} /></Link>;
}
