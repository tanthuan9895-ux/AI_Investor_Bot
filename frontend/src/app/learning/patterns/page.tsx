"use client";

import { PageHeader } from "@/components/layout/page-header";
import { PatternTable } from "@/features/learning/components/pattern-table";

export default function PatternsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Quy luật"
        subtitle="Kết quả lệnh, nhóm lại để tìm quy luật"
      />
      <PatternTable />
    </div>
  );
}
