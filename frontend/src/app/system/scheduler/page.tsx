"use client";

import { PageHeader } from "@/components/layout/page-header";
import { SchedulerStatus } from "@/features/system/components/scheduler-status";

export default function SchedulerPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Lịch chạy"
        subtitle="Lịch và trạng thái các tác vụ tự động"
      />
      <SchedulerStatus />
    </div>
  );
}
