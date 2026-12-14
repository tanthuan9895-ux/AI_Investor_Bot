"use client";

import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/formatters";
import type { HealthCheckResponse, DataFreshnessResponse } from "@/types";

interface SystemHealthSummaryProps {
  health: HealthCheckResponse | undefined;
  freshness: DataFreshnessResponse | undefined;
  loading: boolean;
}

function StatusDot({ ok }: { ok: boolean | undefined }) {
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        ok === undefined
          ? "bg-tm"
          : ok
            ? "bg-positive animate-pulse-soft"
            : "bg-negative"
      )}
    />
  );
}

export function SystemHealthSummary({
  health,
  freshness,
  loading,
}: SystemHealthSummaryProps) {
  const apiOk = health ? health.api === "healthy" : undefined;
  const dbOk = health ? health.database === "healthy" : undefined;
  const dataFresh = freshness?.all_fresh;

  const rows: { label: string; ok: boolean | undefined; status: string }[] = [
    {
      label: "API",
      ok: apiOk,
      status: apiOk === undefined ? "--" : apiOk ? "Healthy" : "Down",
    },
    {
      label: "Database",
      ok: dbOk,
      status: dbOk === undefined ? "--" : dbOk ? "Healthy" : "Down",
    },
    {
      label: "Data",
      ok: dataFresh,
      status:
        dataFresh === undefined ? "--" : dataFresh ? "Fresh" : "Stale",
    },
  ];

  return (
    <div className="bg-surface-1 border border-subtle rounded-lg p-4">
      <span className="text-[11px] font-medium uppercase tracking-wider text-tt block mb-3">
        SYSTEM STATUS
      </span>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-7 rounded-sm bg-surface-2/50",
                "bg-[length:200%_100%] animate-shimmer",
                "bg-gradient-to-r from-surface-2/50 via-surface-3/50 to-surface-2/50"
              )}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-1">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between h-7"
            >
              <div className="flex items-center gap-2.5">
                <StatusDot ok={row.ok} />
                <span className="text-caption text-ts">
                  {row.label}
                </span>
              </div>
              <span
                className={cn(
                  "text-[11px] font-mono font-medium tabular-nums",
                  row.ok === undefined
                    ? "text-tm"
                    : row.ok
                      ? "text-positive"
                      : "text-negative"
                )}
              >
                {row.status}
              </span>
            </div>
          ))}

          <div className="border-t border-subtle mt-3 pt-3">
            <span className="text-[11px] text-tm">
              Last check:{" "}
              {health ? formatRelativeTime(health.timestamp) : "--"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
