import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "warn" | "error" | "off" | "unknown";

const DOT: Record<StatusTone, string> = {
  ok: "bg-gain",
  warn: "bg-warn",
  error: "bg-loss",
  off: "bg-fg-3",
  unknown: "bg-fg-3",
};

/** Dot + text. Status is never shown by colour alone. */
export function StatusDot({ tone, label, className }: { tone: StatusTone; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap", className)}>
      <span aria-hidden className={cn("size-1.5 flex-none rounded-full", DOT[tone])} />
      <span>{label}</span>
    </span>
  );
}
