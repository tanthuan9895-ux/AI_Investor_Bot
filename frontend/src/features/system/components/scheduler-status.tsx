"use client";

import { cn } from "@/lib/utils";
import { Clock, Info } from "lucide-react";
import { StatusBadge } from "@/components/common/status-badge";

interface ScheduledJob {
  name: string;
  schedule: string;
  description: string;
  category: "data" | "strategy" | "learning" | "paper";
}

const SCHEDULED_JOBS: ScheduledJob[] = [
  { name: "Collect 1H candles", schedule: "Every 5 min", description: "Fetch latest 1-hour candles from Binance", category: "data" },
  { name: "Collect 4H candles", schedule: "Every 15 min", description: "Fetch latest 4-hour candles from Binance", category: "data" },
  { name: "Collect 1D candles", schedule: "Every 1 hour", description: "Fetch latest daily candles from Binance", category: "data" },
  { name: "Strategy scan", schedule: "Every 10 min", description: "Run strategy signal generation across all pairs", category: "strategy" },
  { name: "Exit check", schedule: "Every 5 min", description: "Check open positions for exit conditions", category: "strategy" },
  { name: "Outcome processing", schedule: "Every 30 min", description: "Process trade outcomes and update statistics", category: "strategy" },
  { name: "Daily learning", schedule: "01:00 Asia/Ho_Chi_Minh", description: "Run daily learning cycle on recent trades", category: "learning" },
  { name: "Weekly learning", schedule: "Sunday 02:00", description: "Run weekly learning analysis and insights", category: "learning" },
  { name: "Monthly learning", schedule: "1st of month 03:00", description: "Run monthly comprehensive learning review", category: "learning" },
  { name: "Forward paper snapshot", schedule: "01:30 daily", description: "Capture daily paper trading equity snapshot", category: "paper" },
];

const CATEGORY_LABELS: Record<ScheduledJob["category"], string> = {
  data: "Data Collection",
  strategy: "Strategy Execution",
  learning: "Learning Pipeline",
  paper: "Paper Trading",
};

const CATEGORY_COLORS: Record<ScheduledJob["category"], string> = {
  data: "text-[var(--accent-blue)]",
  strategy: "text-[var(--profit)]",
  learning: "text-[var(--accent-violet)]",
  paper: "text-[var(--text-muted)]",
};

export function SchedulerStatus() {
  const grouped = SCHEDULED_JOBS.reduce(
    (acc, job) => {
      if (!acc[job.category]) acc[job.category] = [];
      acc[job.category].push(job);
      return acc;
    },
    {} as Record<string, ScheduledJob[]>,
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Info banner */}
      <div className="glass-panel bg-[var(--bg-elevated)] flex items-start gap-2 px-4 py-3">
        <Info className="mt-0.5 size-3.5 shrink-0 text-[var(--text-muted)]" />
        <p className="text-[12px] text-[var(--text-tertiary)]">
          Scheduler status is based on design configuration. Live job status requires the backend scheduler API (planned).
        </p>
      </div>

      {/* Job tables */}
      {(Object.keys(grouped) as ScheduledJob["category"][]).map((category) => (
        <div key={category} className="glass-panel p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="size-3.5 text-[var(--text-muted)]" />
            <span className="label-text">{CATEGORY_LABELS[category]}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[var(--bg-elevated)]/50 h-11">
                  {["Job", "Schedule", "Last Run", "Next Run", "Status"].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grouped[category].map((job) => (
                  <tr key={job.name} className="border-b border-[var(--border-subtle)] last:border-0 h-12 hover:bg-[var(--glass-highlight)] transition-colors">
                    <td className="px-3 py-0">
                      <span className="text-[13px] font-medium text-[var(--text-primary)]">{job.name}</span>
                      <span className="text-[11px] text-[var(--text-muted)] ml-1.5 hidden sm:inline">{job.description}</span>
                    </td>
                    <td className="px-3 py-0">
                      <span className={cn("font-mono text-[11px] font-medium", CATEGORY_COLORS[category])}>
                        {job.schedule}
                      </span>
                    </td>
                    <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)]">--</td>
                    <td className="px-3 py-0 font-mono text-[11px] text-[var(--text-muted)]">--</td>
                    <td className="px-3 py-0"><StatusBadge status="PENDING" size="sm" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
