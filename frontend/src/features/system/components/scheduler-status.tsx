"use client";

import { cn } from "cn";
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
  data: "text-primary",
  strategy: "text-success",
  learning: "text-warning",
  paper: "text-muted-foreground",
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
    <div className="flex flex-col gap-3">
      {/* Info banner */}
      <div className="flex items-start gap-2 rounded-sm bg-muted/30 px-2 py-1.5 ring-1 ring-foreground/5">
        <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        <p className="text-metadata text-muted-foreground">
          Scheduler status is based on design configuration. Live job status requires the backend scheduler API (planned).
        </p>
      </div>

      {/* Job tables */}
      {(Object.keys(grouped) as ScheduledJob["category"][]).map((category) => (
        <div key={category} className="rounded-md border border-border bg-card p-3">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="size-3.5 text-muted-foreground" />
            <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">{CATEGORY_LABELS[category]}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/50">
                  {["Job", "Schedule", "Last Run", "Next Run", "Status"].map((h) => (
                    <th key={h} className="px-2 py-1 text-left text-metadata font-medium uppercase tracking-wider text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grouped[category].map((job) => (
                  <tr key={job.name} className="border-b border-border/30 last:border-0 h-8">
                    <td className="px-2 py-0">
                      <span className="text-caption font-medium">{job.name}</span>
                      <span className="text-metadata text-muted-foreground ml-1.5 hidden sm:inline">{job.description}</span>
                    </td>
                    <td className="px-2 py-0">
                      <span className={cn("font-data text-metadata font-medium", CATEGORY_COLORS[category])}>
                        {job.schedule}
                      </span>
                    </td>
                    <td className="px-2 py-0 font-data text-metadata text-muted-foreground">--</td>
                    <td className="px-2 py-0 font-data text-metadata text-muted-foreground">--</td>
                    <td className="px-2 py-0"><StatusBadge status="PENDING" size="sm" /></td>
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
