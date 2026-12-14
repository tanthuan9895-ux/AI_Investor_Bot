"use client";

import { PageHeader } from "@/components/layout/page-header";
import { AuditLogPlaceholder } from "@/features/system/components/audit-log-placeholder";

export default function AuditPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Audit Log"
        subtitle="System events and approvals"
      />
      <AuditLogPlaceholder />
    </div>
  );
}
