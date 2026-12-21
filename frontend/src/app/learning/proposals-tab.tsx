"use client";

import { useState } from "react";
import { FlaskConical } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ProposalCard } from "@/features/learning/components/proposal-card";
import { useProposals } from "@/features/learning/hooks/use-learning";

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "PENDING", label: "Pending" },
  { value: "AUTO_APPROVED", label: "Auto-approved" },
  { value: "TESTING", label: "Testing" },
  { value: "VALIDATED", label: "Validated" },
  { value: "INCONCLUSIVE", label: "Inconclusive" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "DISCARDED", label: "Discarded" },
];

export function ProposalsTab() {
  const [status, setStatus] = useState("");

  const { data, isLoading, isError, refetch } = useProposals(
    status || undefined,
    20,
  );

  if (isError) {
    return <ErrorState message="Failed to load proposals." onRetry={() => refetch()} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={status} onValueChange={(v) => setStatus(v ?? "")}>
          <SelectTrigger size="sm" className="w-32 h-7 text-[13px]">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : (data?.proposals ?? []).length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title="No proposals found"
          description="Run a learning analysis to generate strategy improvement proposals."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(data?.proposals ?? []).map((proposal) => (
            <ProposalCard key={proposal.id} proposal={proposal} />
          ))}
        </div>
      )}
    </div>
  );
}
