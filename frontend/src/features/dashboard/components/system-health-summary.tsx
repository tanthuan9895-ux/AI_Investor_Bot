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
        "status-dot shrink-0",
        ok === undefined
          ? "bg-[var(--text-muted)]"
          : ok
            ? "bg-[var(--profit)] text-[var(--profit)]"
            : "bg-[var(--loss)] text-[var(--loss)]"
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
      label: "API Server",
      ok: apiOk,
      status: apiOk === undefined ? "--" : apiOk ? "Connected" : "Down",
    },
    {
      label: "Database",
      ok: dbOk,
      status: dbOk === undefined ? "--" : dbOk ? "Healthy" : "Down",
    },
    {
      label: "Data Pipeline",
      ok: dataFresh,
      status:
        dataFresh === undefined ? "--" : dataFresh ? "Fresh" : "Stale",
    },
  ];

  return (
    <div className="glass-panel p-5 h-full flex flex-col">
      <span className="label-text block mb-4">System Connections</span>

      {loading ? (
        <div className="space-y-3 flex-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-8 rounded-md bg-[var(--bg-raised)] animate-pulse-soft"
            />
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between">
          <div className="space-y-1">
            {rows.map((row) => (
              <div
                key={row.label}
                className={cn(
                  "flex items-center justify-between h-9 px-3 rounded-lg",
                  "transition-colors duration-200",
                  "hover:bg-[var(--glass-highlight)]"
                )}
              >
                <div className="flex items-center gap-3">
                  <StatusDot ok={row.ok} />
                  <span className="text-body-sm text-[var(--text-secondary)]">
                    {row.label}
                  </span>
                </div>
                <span
                  className={cn(
                    "text-[12px] font-mono font-medium tabular-nums",
                    row.ok === undefined
                      ? "text-[var(--text-muted)]"
                      : row.ok
                        ? "text-[var(--profit)]"
                        : "text-[var(--loss)]"
                  )}
                >
                  {row.status}
                </span>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="border-t border-[var(--border-subtle)] mt-4 pt-3">
            <span className="text-[11px] text-[var(--text-muted)] font-mono">
              Last check:{" "}
              {health ? formatRelativeTime(health.timestamp) : "--"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
