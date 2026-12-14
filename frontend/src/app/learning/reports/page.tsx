"use client";

import { PageHeader } from "@/components/layout/page-header";
import { LearningRunTable } from "@/features/learning/components/learning-run-table";

export default function LearningReportsPage() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Learning Reports"
        subtitle="Daily, weekly, and monthly analysis runs"
      />
      <LearningRunTable />
    </div>
  );
}
