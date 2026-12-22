"use client";

import { PageHeader } from "@/components/layout/page-header";
import { AuditLogPlaceholder } from "@/features/system/components/audit-log-placeholder";

export default function AuditPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Nhật ký"
        subtitle="Sự kiện hệ thống và các quyết định duyệt"
      />
      <AuditLogPlaceholder />
    </div>
  );
}
