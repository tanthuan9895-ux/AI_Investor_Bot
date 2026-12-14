"use client";

import { cn } from "@/lib/utils";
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
        ok === undefined ? "bg-tm" : ok ? "bg-positive animate-pulse-soft" : "bg-negative",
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
    <div className="rounded-lg bg-surface-1 px-4 py-3 flex items-center gap-3">
      <div className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-md",
        ok === undefined ? "bg-surface-2" : ok ? "bg-positive-muted" : "bg-negative-muted",
      )}>
        <Icon className={cn("size-4", ok === undefined ? "text-tm" : ok ? "text-positive" : "text-negative")} />
      </div>
      <div className="flex flex-1 flex-col">
        <span className="text-[13px] font-medium text-tp">{label}</span>
        {loading ? (
          <Skeleton className="h-3 w-16 mt-1" />
        ) : (
          <div className="flex items-center gap-1.5 mt-0.5">
            <StatusDot ok={ok} />
            <span className="text-[11px] text-tm">{detail}</span>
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
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <HealthCard icon={Activity} label="API Service" ok={apiOk} detail={apiDetail} loading={isLoading} />
        <HealthCard icon={Database} label="Database" ok={dbOk} detail={dbDetail} loading={isLoading} />
        <div className="rounded-lg bg-surface-1 px-4 py-3 flex items-center gap-3">
          <div className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-md",
            overallStatus === undefined ? "bg-surface-2" : overallStatus === "HEALTHY" ? "bg-positive-muted" : overallStatus === "DEGRADED" ? "bg-caution-muted" : "bg-negative-muted",
          )}>
            <Shield className={cn(
              "size-4",
              overallStatus === undefined ? "text-tm" : overallStatus === "HEALTHY" ? "text-positive" : overallStatus === "DEGRADED" ? "text-caution" : "text-negative",
            )} />
          </div>
          <div className="flex flex-1 flex-col">
            <span className="text-[13px] font-medium text-tp">Overall Status</span>
            {isLoading ? (
              <Skeleton className="h-4 w-20 mt-1" />
            ) : overallStatus ? (
              <StatusBadge status={overallStatus} size="sm" />
            ) : (
              <span className="text-[11px] text-tm">--</span>
            )}
          </div>
        </div>
      </div>
      <span className="text-[11px] text-tm">
        Last checked: {health ? formatRelativeTime(health.timestamp) : "--"}
      </span>
    </div>
  );
}
