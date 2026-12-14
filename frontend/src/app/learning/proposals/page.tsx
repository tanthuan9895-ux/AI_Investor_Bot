"use client";

import { useState } from "react";
import { FlaskConical, Info } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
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
  { value: "TESTING", label: "Testing" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "PROMOTED", label: "Promoted" },
  { value: "DISCARDED", label: "Discarded" },
];

export default function ProposalsPage() {
  const [status, setStatus] = useState("");

  const { data, isLoading, isError, refetch } = useProposals(
    status || undefined,
    20,
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Strategy Proposals"
        subtitle="AI-generated experiment recommendations"
      />

      {/* Safety banner */}
      <div className="flex items-start gap-2 rounded-lg border border-border/50 bg-muted/30 px-4 py-3">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Proposals are hypotheses generated from pattern analysis. Approving a
          proposal starts shadow testing only -- it does <strong>NOT</strong>{" "}
          deploy changes to the active strategy. No live trades will be affected
          until a proposal is explicitly promoted after successful testing.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={status} onValueChange={(v) => setStatus(v ?? "")}>
          <SelectTrigger size="sm" className="w-36">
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

      {isError ? (
        <ErrorState
          message="Failed to load proposals."
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-full" />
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
