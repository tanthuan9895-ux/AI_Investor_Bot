"use client";

import { ScrollText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/common/empty-state";

export function AuditLogPlaceholder() {
  return (
    <Card>
      <CardContent>
        <EmptyState
          icon={ScrollText}
          title="Audit Log"
          description="Audit log will display system events, approvals, rejections, and configuration changes. Requires a dedicated audit API endpoint (planned)."
        />
      </CardContent>
    </Card>
  );
}
