import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Secondary KPI: label, value, one line of context. No card around it. */
export function Metric(props: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  valueClassName?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", props.className)}>
      <div className="flex items-center gap-1.5 text-label text-fg-2">{props.label}</div>
      <div className={cn("num truncate text-metric text-fg", props.valueClassName)}>{props.value}</div>
      {props.sub && <div className="text-caption text-fg-3">{props.sub}</div>}
    </div>
  );
}

/** The one dominant number on a page (Net P&L). */
export function HeroMetric(props: {
  label: ReactNode;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
  valueClassName?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", props.className)}>
      <div className="flex items-center gap-1.5 text-label text-fg-2">{props.label}</div>
      <div className={cn("num text-[30px] font-semibold leading-9 tracking-[-0.02em] text-fg sm:text-hero", props.valueClassName)}>
        {props.value}
        {props.unit && <span className="ml-1.5 text-[18px] font-medium tracking-normal text-fg-2">{props.unit}</span>}
      </div>
      {props.sub && <div className="text-small text-fg-2">{props.sub}</div>}
    </div>
  );
}
