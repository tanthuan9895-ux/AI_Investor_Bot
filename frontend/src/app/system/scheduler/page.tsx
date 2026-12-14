"use client";

import { PageHeader } from "@/components/layout/page-header";
import { SchedulerStatus } from "@/features/system/components/scheduler-status";

export default function SchedulerPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Scheduler"
        subtitle="Job execution schedule and status"
      />
      <SchedulerStatus />
    </div>
  );
}
