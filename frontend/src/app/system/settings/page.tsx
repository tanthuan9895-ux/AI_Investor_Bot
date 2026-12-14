"use client";

import { Globe, Clock, Info, Package } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { API_BASE_URL } from "@/config/api";

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 h-8 border-b border-border/30 last:border-0">
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className="font-data text-caption font-medium text-foreground">{value}</span>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Settings"
        subtitle="Application configuration"
      />

      {/* API Configuration */}
      <div className="rounded-md border border-border bg-card p-3">
        <div className="flex items-center gap-2 mb-2">
          <Globe className="size-3.5 text-muted-foreground" />
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">API Configuration</span>
        </div>
        <SettingRow label="API Base URL" value={API_BASE_URL} />
        <SettingRow label="Request Timeout" value="30 seconds" />
      </div>

      {/* Timezone */}
      <div className="rounded-md border border-border bg-card p-3">
        <div className="flex items-center gap-2 mb-2">
          <Clock className="size-3.5 text-muted-foreground" />
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Timezone</span>
        </div>
        <SettingRow label="Timezone" value="Asia/Ho_Chi_Minh" />
        <SettingRow label="UTC Offset" value="+07:00" />
      </div>

      {/* App Info */}
      <div className="rounded-md border border-border bg-card p-3">
        <div className="flex items-center gap-2 mb-2">
          <Package className="size-3.5 text-muted-foreground" />
          <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Application Info</span>
        </div>
        <SettingRow label="Application" value="AI Investor Bot" />
        <SettingRow label="Frontend" value="Next.js + React" />
        <SettingRow label="Backend" value="FastAPI + Python" />
        <SettingRow label="Exchange" value="Binance (Paper)" />
      </div>

      {/* Note */}
      <div className="flex items-start gap-2 rounded-sm bg-muted/20 px-2 py-1.5 ring-1 ring-foreground/5">
        <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        <p className="text-metadata text-muted-foreground">
          Settings are configured via environment variables and the{" "}
          <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-foreground">.env</code> file. Changes require restart.
        </p>
      </div>
    </div>
  );
}
