"use client";

import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatRelativeTime } from "@/lib/formatters";
import { FlaskConical } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import type { StrategyProposal } from "@/types";

interface ProposalsResponse {
  proposals: StrategyProposal[];
}

function fetchTestingProposals(): Promise<ProposalsResponse> {
  return apiGet<ProposalsResponse>("/api/learning/proposals", {
    status: "TESTING",
    limit: "20",
  });
}

export default function ExperimentsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["proposals", "testing"],
    queryFn: fetchTestingProposals,
  });

  const proposals = data?.proposals ?? [];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Experiments"
        subtitle="Strategy proposals currently in testing status"
      />

      {isLoading && (
        <div className="rounded-lg bg-surface-1 p-4 space-y-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <div className="rounded-lg bg-surface-1 p-4">
          <ErrorState title="Failed to load experiments" onRetry={() => refetch()} />
        </div>
      )}

      {!isLoading && !isError && proposals.length === 0 && (
        <div className="rounded-lg bg-surface-1 p-4">
          <EmptyState
            icon={FlaskConical}
            title="No active experiments"
            description="Proposals promoted to TESTING status will appear here."
          />
        </div>
      )}

      {proposals.length > 0 && (
        <div className="space-y-3">
          {proposals.map((proposal) => (
            <div key={proposal.id} className="rounded-lg bg-surface-1 p-4">
              <div className="flex items-center gap-2 mb-2">
                <FlaskConical className="size-3.5 text-ai" />
                <span className="text-[13px] font-medium text-tp">{proposal.title}</span>
                <StatusBadge status={proposal.status} size="sm" />
              </div>
              <p className="text-[12px] text-ts">{proposal.description}</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1 mt-3 text-[11px]">
                <div className="flex justify-between h-6 items-center">
                  <span className="text-tm">Change Type</span>
                  <span className="font-mono font-medium text-tp">{proposal.change_type}</span>
                </div>
                <div className="flex justify-between h-6 items-center">
                  <span className="text-tm">Sample</span>
                  <span className="font-mono font-medium text-tp">{proposal.sample_size}</span>
                </div>
                <div className="flex justify-between h-6 items-center">
                  <span className="text-tm">Created</span>
                  <span className="font-mono font-medium text-tp">{formatRelativeTime(proposal.created_at)}</span>
                </div>
                {proposal.reviewed_by && (
                  <div className="flex justify-between h-6 items-center">
                    <span className="text-tm">Reviewed By</span>
                    <span className="font-mono font-medium text-tp">{proposal.reviewed_by}</span>
                  </div>
                )}
              </div>
              <details className="mt-2">
                <summary className="text-[11px] text-tm cursor-pointer hover:text-ts">View rationale & change</summary>
                <div className="mt-2 space-y-2 text-[12px]">
                  <div>
                    <span className="font-medium text-ts">Rationale:</span>
                    <p className="text-tt mt-0.5">{proposal.rationale}</p>
                  </div>
                  <div>
                    <span className="font-medium text-ts">Proposed Change:</span>
                    <pre className="mt-1 rounded-md bg-surface-ground border border-subtle p-3 text-tt whitespace-pre-wrap font-mono text-[12px]">
                      {proposal.proposed_change}
                    </pre>
                  </div>
                </div>
              </details>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-md bg-caution-muted/30 border border-caution/20 px-3 py-2">
        <p className="text-[12px] text-caution italic">
          Approving an experiment does NOT deploy any strategy change. All changes require Quality Gate validation and manual human review.
        </p>
      </div>
    </div>
  );
}
