"use client";

import { Globe, Clock, Info, Package } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { API_BASE_URL } from "@/config/api";

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 h-9 border-b border-subtle/50 last:border-0">
      <span className="text-[13px] text-ts">{label}</span>
      <span className="font-mono text-[13px] font-medium text-tp">{value}</span>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Settings"
        subtitle="Application configuration"
      />

      {/* API Configuration */}
      <div className="rounded-lg bg-surface-1 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Globe className="size-3.5 text-tm" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-tm">API Configuration</span>
        </div>
        <SettingRow label="API Base URL" value={API_BASE_URL} />
        <SettingRow label="Request Timeout" value="30 seconds" />
      </div>

      {/* Timezone */}
      <div className="rounded-lg bg-surface-1 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="size-3.5 text-tm" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Timezone</span>
        </div>
        <SettingRow label="Timezone" value="Asia/Ho_Chi_Minh" />
        <SettingRow label="UTC Offset" value="+07:00" />
      </div>

      {/* App Info */}
      <div className="rounded-lg bg-surface-1 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Package className="size-3.5 text-tm" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-tm">Application Info</span>
        </div>
        <SettingRow label="Application" value="AI Investor Bot" />
        <SettingRow label="Frontend" value="Next.js + React" />
        <SettingRow label="Backend" value="FastAPI + Python" />
        <SettingRow label="Exchange" value="Binance (Paper)" />
      </div>

      {/* Note */}
      <div className="flex items-start gap-2 rounded-md bg-surface-2 px-3 py-2 border border-subtle">
        <Info className="mt-0.5 size-3.5 shrink-0 text-tm" />
        <p className="text-[12px] text-tt">
          Settings are configured via environment variables and the{" "}
          <code className="rounded-sm bg-surface-ground px-1 py-0.5 font-mono text-tp">.env</code> file. Changes require restart.
        </p>
      </div>
    </div>
  );
}
