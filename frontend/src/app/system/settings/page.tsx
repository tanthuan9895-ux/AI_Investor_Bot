"use client";

import { Globe, Clock, Info, Package } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { API_BASE_URL } from "@/config/api";

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 h-9 border-b border-[var(--border-subtle)] last:border-0">
      <span className="text-[13px] text-[var(--text-secondary)]">{label}</span>
      <span className="font-mono text-[13px] font-medium text-[var(--text-primary)]">{value}</span>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        subtitle="Application configuration"
      />

      {/* API Configuration */}
      <div className="glass-panel p-5">
        <div className="flex items-center gap-2 mb-4">
          <Globe className="size-3.5 text-[var(--text-muted)]" />
          <span className="label-text">API Configuration</span>
        </div>
        <SettingRow label="API Base URL" value={API_BASE_URL} />
        <SettingRow label="Request Timeout" value="30 seconds" />
      </div>

      {/* Timezone */}
      <div className="glass-panel p-5">
        <div className="flex items-center gap-2 mb-4">
          <Clock className="size-3.5 text-[var(--text-muted)]" />
          <span className="label-text">Timezone</span>
        </div>
        <SettingRow label="Timezone" value="Asia/Ho_Chi_Minh" />
        <SettingRow label="UTC Offset" value="+07:00" />
      </div>

      {/* App Info */}
      <div className="glass-panel p-5">
        <div className="flex items-center gap-2 mb-4">
          <Package className="size-3.5 text-[var(--text-muted)]" />
          <span className="label-text">Application Info</span>
        </div>
        <SettingRow label="Application" value="AI Investor Bot" />
        <SettingRow label="Frontend" value="Next.js + React" />
        <SettingRow label="Backend" value="FastAPI + Python" />
        <SettingRow label="Exchange" value="Binance (Paper)" />
      </div>

      {/* Note */}
      <div className="glass-panel bg-[var(--bg-elevated)] flex items-start gap-2 px-4 py-3">
        <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--text-muted)]" />
        <p className="text-[12px] text-[var(--text-tertiary)]">
          Settings are configured via environment variables and the{" "}
          <code className="rounded-sm bg-[var(--bg-deepest)] px-1 py-0.5 font-mono text-[var(--text-primary)]">.env</code> file. Changes require restart.
        </p>
      </div>
    </div>
  );
}
