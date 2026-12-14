"use client";

import { cn } from "cn";
import { Card, CardContent } from "@/components/ui/card";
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
        "inline-block size-1.5 shrink-0 rounded-full",
        ok === undefined
          ? "bg-muted-foreground"
          : ok
            ? "bg-success"
            : "bg-danger"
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
    <Card size="sm">
      <CardContent className="pt-3 pb-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] block mb-2">
          SYSTEM STATUS
        </span>

        {loading ? (
          <div className="space-y-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-6 animate-pulse rounded-sm bg-surface-elevated"
              />
            ))}
          </div>
        ) : (
          <div>
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between h-6"
              >
                <div className="flex items-center gap-2">
                  <StatusDot ok={row.ok} />
                  <span className="text-caption text-foreground">
                    {row.label}
                  </span>
                </div>
                <span
                  className={cn(
                    "text-metadata font-mono tabular-nums",
                    row.ok === undefined
                      ? "text-[var(--text-muted)]"
                      : row.ok
                        ? "text-success"
                        : "text-danger"
                  )}
                >
                  {row.status}
                </span>
              </div>
            ))}

            <div className="border-t border-[var(--border)] mt-2 pt-2">
              <span className="text-metadata text-[var(--text-muted)]">
                Last check:{" "}
                {health ? formatRelativeTime(health.timestamp) : "--"}
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
