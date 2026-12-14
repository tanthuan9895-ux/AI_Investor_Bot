"use client";

import { cn } from "cn";
import { Clock, Info } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/common/status-badge";

interface ScheduledJob {
  name: string;
  schedule: string;
  description: string;
  category: "data" | "strategy" | "learning" | "paper";
}

const SCHEDULED_JOBS: ScheduledJob[] = [
  {
    name: "Collect 1H candles",
    schedule: "Every 5 min",
    description: "Fetch latest 1-hour candles from Binance",
    category: "data",
  },
  {
    name: "Collect 4H candles",
    schedule: "Every 15 min",
    description: "Fetch latest 4-hour candles from Binance",
    category: "data",
  },
  {
    name: "Collect 1D candles",
    schedule: "Every 1 hour",
    description: "Fetch latest daily candles from Binance",
    category: "data",
  },
  {
    name: "Strategy scan",
    schedule: "Every 10 min",
    description: "Run strategy signal generation across all pairs",
    category: "strategy",
  },
  {
    name: "Exit check",
    schedule: "Every 5 min",
    description: "Check open positions for exit conditions",
    category: "strategy",
  },
  {
    name: "Outcome processing",
    schedule: "Every 30 min",
    description: "Process trade outcomes and update statistics",
    category: "strategy",
  },
  {
    name: "Daily learning",
    schedule: "01:00 Asia/Ho_Chi_Minh",
    description: "Run daily learning cycle on recent trades",
    category: "learning",
  },
  {
    name: "Weekly learning",
    schedule: "Sunday 02:00",
    description: "Run weekly learning analysis and insights",
    category: "learning",
  },
  {
    name: "Monthly learning",
    schedule: "1st of month 03:00",
    description: "Run monthly comprehensive learning review",
    category: "learning",
  },
  {
    name: "Forward paper snapshot",
    schedule: "01:30 daily",
    description: "Capture daily paper trading equity snapshot",
    category: "paper",
  },
];

const CATEGORY_LABELS: Record<ScheduledJob["category"], string> = {
  data: "Data Collection",
  strategy: "Strategy Execution",
  learning: "Learning Pipeline",
  paper: "Paper Trading",
};

const CATEGORY_COLORS: Record<ScheduledJob["category"], string> = {
  data: "bg-primary/10 text-primary",
  strategy: "bg-success/10 text-success",
  learning: "bg-warning/10 text-warning",
  paper: "bg-muted text-muted-foreground",
};

export function SchedulerStatus() {
  // Group jobs by category
  const grouped = SCHEDULED_JOBS.reduce(
    (acc, job) => {
      if (!acc[job.category]) acc[job.category] = [];
      acc[job.category].push(job);
      return acc;
    },
    {} as Record<string, ScheduledJob[]>,
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Info banner */}
      <div className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2.5 ring-1 ring-foreground/5">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">
          Scheduler status is based on design configuration. Live job status,
          last run times, and next run estimates require the backend scheduler
          API endpoint (planned).
        </p>
      </div>

      {/* Job tables by category */}
      {(Object.keys(grouped) as ScheduledJob["category"][]).map((category) => (
        <Card key={category}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="size-4 text-muted-foreground" />
              {CATEGORY_LABELS[category]}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                      Job Name
                    </th>
                    <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                      Schedule
                    </th>
                    <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                      Last Run
                    </th>
                    <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                      Next Run
                    </th>
                    <th className="pb-2 text-xs font-medium text-muted-foreground">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {grouped[category].map((job) => (
                    <tr
                      key={job.name}
                      className="border-b border-border/50 last:border-0"
                    >
                      <td className="py-2.5 pr-4">
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">
                            {job.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {job.description}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium",
                            CATEGORY_COLORS[category],
                          )}
                        >
                          {job.schedule}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        --
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                        --
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status="PENDING" size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
