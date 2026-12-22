"use client";

import { ChevronDown } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";

/** Native select in the v2 pill style (keyboard and mobile pickers work out of the box). */
export function SelectPill<T extends string>({ value, onChange, options, label }: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
  label: string;
}) {
  return (
    <span className="relative inline-flex">
      <select
        aria-label={label}
        title={label}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        style={{ paddingRight: 32 }}
        className="fx-select cursor-pointer appearance-none outline-none focus-visible:ring-2 focus-visible:ring-white/30"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} style={{ background: "#1c2236", color: "#f3f4f8" }}>{o.label}</option>
        ))}
      </select>
      <ChevronDown size={14} strokeWidth={ICON_STROKE} aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 fx-muted" />
    </span>
  );
}
