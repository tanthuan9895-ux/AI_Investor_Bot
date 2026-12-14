"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PatternTable } from "@/features/learning/components/pattern-table";

export default function PatternsPage() {
  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Pattern Detection"
        subtitle="Trade outcomes grouped for pattern analysis"
      />
      <PatternTable />
    </div>
  );
}
