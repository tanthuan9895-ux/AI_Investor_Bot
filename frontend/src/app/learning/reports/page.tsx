"use client";

import { PageHeader } from "@/components/layout/page-header";
import { LearningRunTable } from "@/features/learning/components/learning-run-table";

export default function LearningReportsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Báo cáo học máy"
        subtitle="Các lần phân tích hằng ngày, hằng tuần, hằng tháng"
      />
      <LearningRunTable />
    </div>
  );
}
