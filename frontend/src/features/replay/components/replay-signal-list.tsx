"use client";

import Link from "next/link";
import { cn } from "cn";
import { StatusBadge } from "@/components/common/status-badge";
import { formatDateTime } from "@/lib/formatters";
import { Check, X } from "lucide-react";
import type { ReplaySignalListItem } from "@/types/replay";

interface ReplaySignalListProps {
  signals: ReplaySignalListItem[];
}

function BoolIcon({ value }: { value: boolean }) {
  return value ? (
    <Check className="size-4 text-success" />
  ) : (
    <X className="size-4 text-muted-foreground" />
  );
}

function DirectionBadge({ direction }: { direction: string }) {
  const isLong = direction === "LONG";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-medium",
        isLong ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
      )}
    >
      {direction}
    </span>
  );
}

export function ReplaySignalList({ signals }: ReplaySignalListProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-foreground/10 text-left text-xs text-muted-foreground">
            <th className="pb-3 pr-4 font-medium">Time</th>
            <th className="pb-3 pr-4 font-medium">Symbol</th>
            <th className="pb-3 pr-4 font-medium">Direction</th>
            <th className="pb-3 pr-4 font-medium">Status</th>
            <th className="pb-3 pr-4 font-medium">Approval</th>
            <th className="pb-3 pr-4 font-medium text-right">Score</th>
            <th className="pb-3 pr-4 font-medium text-center">Trade</th>
            <th className="pb-3 font-medium text-center">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {signals.map((sig) => (
            <tr
              key={sig.signal_uid}
              className="border-b border-foreground/5 transition-colors hover:bg-muted/30"
            >
              <td className="py-3 pr-4">
                <Link
                  href={`/replay/${sig.signal_uid}`}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  {formatDateTime(sig.created_at)}
                </Link>
              </td>
              <td className="py-3 pr-4">
                <Link
                  href={`/replay/${sig.signal_uid}`}
                  className="font-medium text-foreground hover:underline"
                >
                  {sig.symbol}
                </Link>
              </td>
              <td className="py-3 pr-4">
                <DirectionBadge direction={sig.direction} />
              </td>
              <td className="py-3 pr-4">
                <StatusBadge status={sig.status} size="sm" />
              </td>
              <td className="py-3 pr-4">
                <StatusBadge status={sig.approval_status} size="sm" />
              </td>
              <td className="py-3 pr-4 text-right tabular-nums font-medium">
                {sig.score}
              </td>
              <td className="py-3 pr-4 text-center">
                <BoolIcon value={sig.has_trade} />
              </td>
              <td className="py-3 text-center">
                <BoolIcon value={sig.has_outcome} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
