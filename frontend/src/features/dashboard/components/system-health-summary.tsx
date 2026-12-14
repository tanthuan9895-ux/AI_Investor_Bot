"use client";

import { cn } from "cn";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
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
        "inline-block size-2.5 shrink-0 rounded-full",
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>System Health</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-6 animate-pulse rounded-md bg-muted"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StatusDot ok={apiOk} />
                <span className="text-sm">API</span>
              </div>
              <span className="text-xs text-muted-foreground">
                {apiOk === undefined ? "--" : apiOk ? "Healthy" : "Down"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StatusDot ok={dbOk} />
                <span className="text-sm">Database</span>
              </div>
              <span className="text-xs text-muted-foreground">
                {dbOk === undefined ? "--" : dbOk ? "Healthy" : "Down"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <StatusDot ok={dataFresh} />
                <span className="text-sm">Data Freshness</span>
              </div>
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                  dataFresh === undefined
                    ? "bg-muted text-muted-foreground"
                    : dataFresh
                      ? "bg-success/10 text-success"
                      : "bg-warning/10 text-warning"
                )}
              >
                {dataFresh === undefined
                  ? "--"
                  : dataFresh
                    ? "Fresh"
                    : "Stale"}
              </span>
            </div>

            <div className="border-t border-border pt-3">
              <span className="text-xs text-muted-foreground">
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
