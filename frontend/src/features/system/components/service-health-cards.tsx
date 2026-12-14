"use client";

import { cn } from "cn";
import { Activity, Database, Shield } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/common/status-badge";
import { formatRelativeTime } from "@/lib/formatters";
import { useHealthCheck } from "../hooks/use-system";

function StatusDot({ ok }: { ok: boolean | undefined }) {
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        ok === undefined ? "bg-muted-foreground" : ok ? "bg-success" : "bg-danger",
      )}
    />
  );
}

function HealthCard({
  icon: Icon,
  label,
  ok,
  detail,
  loading,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  ok: boolean | undefined;
  detail: string;
  loading: boolean;
}) {
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 flex items-center gap-3">
      <div className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-sm",
        ok === undefined ? "bg-muted" : ok ? "bg-success/10" : "bg-danger/10",
      )}>
        <Icon className={cn("size-4", ok === undefined ? "text-muted-foreground" : ok ? "text-success" : "text-danger")} />
      </div>
      <div className="flex flex-1 flex-col">
        <span className="text-caption font-medium">{label}</span>
        {loading ? (
          <Skeleton className="h-3 w-16 mt-0.5" />
        ) : (
          <div className="flex items-center gap-1.5 mt-0.5">
            <StatusDot ok={ok} />
            <span className="text-metadata text-muted-foreground">{detail}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ServiceHealthCards() {
  const { data: health, isLoading } = useHealthCheck();

  const apiOk = health ? health.api === "ok" : undefined;
  const dbOk = health ? health.database === "ok" || health.database === "healthy" : undefined;
  const overallStatus = health
    ? health.status === "ok" ? "HEALTHY" : health.status === "degraded" ? "DEGRADED" : "ERROR"
    : undefined;

  const apiDetail = apiOk === undefined ? "--" : apiOk ? "Operational" : "Down";
  const dbDetail = dbOk === undefined ? "--" : dbOk ? "Connected" : health?.database ?? "Error";

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <HealthCard icon={Activity} label="API Service" ok={apiOk} detail={apiDetail} loading={isLoading} />
        <HealthCard icon={Database} label="Database" ok={dbOk} detail={dbDetail} loading={isLoading} />
        <div className="rounded-md border border-border bg-card px-3 py-2 flex items-center gap-3">
          <div className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-sm",
            overallStatus === undefined ? "bg-muted" : overallStatus === "HEALTHY" ? "bg-success/10" : overallStatus === "DEGRADED" ? "bg-warning/10" : "bg-danger/10",
          )}>
            <Shield className={cn(
              "size-4",
              overallStatus === undefined ? "text-muted-foreground" : overallStatus === "HEALTHY" ? "text-success" : overallStatus === "DEGRADED" ? "text-warning" : "text-danger",
            )} />
          </div>
          <div className="flex flex-1 flex-col">
            <span className="text-caption font-medium">Overall Status</span>
            {isLoading ? (
              <Skeleton className="h-4 w-20 mt-0.5" />
            ) : overallStatus ? (
              <StatusBadge status={overallStatus} size="sm" />
            ) : (
              <span className="text-metadata text-muted-foreground">--</span>
            )}
          </div>
        </div>
      </div>
      <span className="text-metadata text-muted-foreground">
        Last checked: {health ? formatRelativeTime(health.timestamp) : "--"}
      </span>
    </div>
  );
}
