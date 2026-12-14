"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/common/status-badge";
import { formatDateTime } from "@/lib/formatters";
import { Check, X } from "lucide-react";
import type { ReplaySignalListItem } from "@/types/replay";

interface ReplaySignalListProps {
  signals: ReplaySignalListItem[];
}

function BoolIcon({ value }: { value: boolean }) {
  return value ? (
    <Check className="size-4 text-positive" />
  ) : (
    <X className="size-4 text-tm" />
  );
}

function DirectionBadge({ direction }: { direction: string }) {
  const isLong = direction === "LONG";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium",
        isLong ? "bg-positive-muted text-positive" : "bg-negative-muted text-negative",
      )}
    >
      {direction}
    </span>
  );
}

export function ReplaySignalList({ signals }: ReplaySignalListProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-subtle bg-surface-2/50 text-left">
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm">Time</th>
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm">Symbol</th>
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm">Direction</th>
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm">Status</th>
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm">Approval</th>
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm text-right">Score</th>
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm text-center">Trade</th>
            <th className="px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-tm text-center">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {signals.map((sig) => (
            <tr
              key={sig.signal_uid}
              className="border-b border-subtle/50 transition-colors hover:bg-surface-2/30 h-11"
            >
              <td className="px-2 py-0">
                <Link
                  href={`/replay/${sig.signal_uid}`}
                  className="text-[11px] text-tm hover:text-tp hover:underline"
                >
                  {formatDateTime(sig.created_at)}
                </Link>
              </td>
              <td className="px-2 py-0">
                <Link
                  href={`/replay/${sig.signal_uid}`}
                  className="font-mono text-[13px] font-medium text-tp hover:underline"
                >
                  {sig.symbol}
                </Link>
              </td>
              <td className="px-2 py-0">
                <DirectionBadge direction={sig.direction} />
              </td>
              <td className="px-2 py-0">
                <StatusBadge status={sig.status} size="sm" />
              </td>
              <td className="px-2 py-0">
                <StatusBadge status={sig.approval_status} size="sm" />
              </td>
              <td className="px-2 py-0 text-right font-mono text-[13px] font-medium text-tp">
                {sig.score}
              </td>
              <td className="px-2 py-0 text-center">
                <BoolIcon value={sig.has_trade} />
              </td>
              <td className="px-2 py-0 text-center">
                <BoolIcon value={sig.has_outcome} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
