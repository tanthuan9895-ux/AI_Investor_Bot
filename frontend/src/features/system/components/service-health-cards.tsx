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
        "status-dot inline-block shrink-0",
        ok === undefined ? "bg-[var(--text-muted)]" : ok ? "bg-[var(--profit)] text-[var(--profit)]" : "bg-[var(--loss)] text-[var(--loss)]",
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
    <div className="glass-kpi flex items-center gap-3">
      <div className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg",
        ok === undefined ? "bg-[var(--bg-elevated)]" : ok ? "bg-[var(--profit-muted)]" : "bg-[var(--loss-muted)]",
      )}>
        <Icon className={cn("size-4", ok === undefined ? "text-[var(--text-muted)]" : ok ? "text-[var(--profit)]" : "text-[var(--loss)]")} />
      </div>
      <div className="flex flex-1 flex-col">
        <span className="text-[13px] font-medium text-[var(--text-primary)]">{label}</span>
        {loading ? (
          <Skeleton className="h-3 w-16 mt-1" />
        ) : (
          <div className="flex items-center gap-1.5 mt-0.5">
            <StatusDot ok={ok} />
            <span className="text-[11px] text-[var(--text-muted)]">{detail}</span>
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
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <HealthCard icon={Activity} label="API Service" ok={apiOk} detail={apiDetail} loading={isLoading} />
        <HealthCard icon={Database} label="Database" ok={dbOk} detail={dbDetail} loading={isLoading} />
        <div className="glass-kpi flex items-center gap-3">
          <div className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            overallStatus === undefined ? "bg-[var(--bg-elevated)]" : overallStatus === "HEALTHY" ? "bg-[var(--profit-muted)]" : overallStatus === "DEGRADED" ? "bg-[var(--caution-muted)]" : "bg-[var(--loss-muted)]",
          )}>
            <Shield className={cn(
              "size-4",
              overallStatus === undefined ? "text-[var(--text-muted)]" : overallStatus === "HEALTHY" ? "text-[var(--profit)]" : overallStatus === "DEGRADED" ? "text-[var(--caution)]" : "text-[var(--loss)]",
            )} />
          </div>
          <div className="flex flex-1 flex-col">
            <span className="text-[13px] font-medium text-[var(--text-primary)]">Overall Status</span>
            {isLoading ? (
              <Skeleton className="h-4 w-20 mt-1" />
            ) : overallStatus ? (
              <StatusBadge status={overallStatus} size="sm" />
            ) : (
              <span className="text-[11px] text-[var(--text-muted)]">--</span>
            )}
          </div>
        </div>
      </div>
      <span className="text-[11px] text-[var(--text-muted)]">
        Last checked: {health ? formatRelativeTime(health.timestamp) : "--"}
      </span>
    </div>
  );
}
