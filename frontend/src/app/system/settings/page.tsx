"use client";

import { Globe, Clock, Info, Package } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { API_BASE_URL } from "@/config/api";

function SettingRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-foreground">{value}</span>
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
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="size-4 text-muted-foreground" />
            API Configuration
          </CardTitle>
          <CardDescription>
            Backend API connection settings
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border">
            <SettingRow label="API Base URL" value={API_BASE_URL} />
            <SettingRow label="Request Timeout" value="30 seconds" />
          </div>
        </CardContent>
      </Card>

      {/* Timezone */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="size-4 text-muted-foreground" />
            Timezone
          </CardTitle>
          <CardDescription>
            Application timezone for display and scheduling
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border">
            <SettingRow label="Timezone" value="Asia/Ho_Chi_Minh" />
            <SettingRow label="UTC Offset" value="+07:00" />
          </div>
        </CardContent>
      </Card>

      {/* App Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="size-4 text-muted-foreground" />
            Application Info
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border">
            <SettingRow label="Application" value="AI Investor Bot" />
            <SettingRow label="Frontend" value="Next.js + React" />
            <SettingRow label="Backend" value="FastAPI + Python" />
            <SettingRow label="Exchange" value="Binance (Paper)" />
          </div>
        </CardContent>
      </Card>

      {/* Note */}
      <div className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2.5 ring-1 ring-foreground/5">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">
          Settings are configured via environment variables and the{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
            .env
          </code>{" "}
          file. Changes require an application restart.
        </p>
      </div>
    </div>
  );
}
