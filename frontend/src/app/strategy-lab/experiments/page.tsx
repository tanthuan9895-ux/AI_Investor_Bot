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
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Experiments"
        subtitle="Strategy proposals currently in testing status"
      />

      {isLoading && (
        <div className="rounded-md border border-border bg-card p-3 space-y-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <div className="rounded-md border border-border bg-card p-3">
          <ErrorState title="Failed to load experiments" onRetry={() => refetch()} />
        </div>
      )}

      {!isLoading && !isError && proposals.length === 0 && (
        <div className="rounded-md border border-border bg-card p-3">
          <EmptyState
            icon={FlaskConical}
            title="No active experiments"
            description="Proposals promoted to TESTING status will appear here."
          />
        </div>
      )}

      {proposals.length > 0 && (
        <div className="space-y-2">
          {proposals.map((proposal) => (
            <div key={proposal.id} className="rounded-md border border-border bg-card p-3">
              <div className="flex items-center gap-2 mb-1.5">
                <FlaskConical className="size-3.5 text-muted-foreground" />
                <span className="text-caption font-medium">{proposal.title}</span>
                <StatusBadge status={proposal.status} size="sm" />
              </div>
              <p className="text-metadata text-muted-foreground">{proposal.description}</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-0.5 mt-2 text-metadata">
                <div className="flex justify-between h-5 items-center">
                  <span className="text-muted-foreground">Change Type</span>
                  <span className="font-data font-medium">{proposal.change_type}</span>
                </div>
                <div className="flex justify-between h-5 items-center">
                  <span className="text-muted-foreground">Sample</span>
                  <span className="font-data font-medium">{proposal.sample_size}</span>
                </div>
                <div className="flex justify-between h-5 items-center">
                  <span className="text-muted-foreground">Created</span>
                  <span className="font-data font-medium">{formatRelativeTime(proposal.created_at)}</span>
                </div>
                {proposal.reviewed_by && (
                  <div className="flex justify-between h-5 items-center">
                    <span className="text-muted-foreground">Reviewed By</span>
                    <span className="font-data font-medium">{proposal.reviewed_by}</span>
                  </div>
                )}
              </div>
              <details className="mt-1.5">
                <summary className="text-metadata text-muted-foreground cursor-pointer">View rationale & change</summary>
                <div className="mt-1 space-y-1 text-metadata">
                  <div>
                    <span className="font-medium">Rationale:</span>
                    <p className="text-muted-foreground">{proposal.rationale}</p>
                  </div>
                  <div>
                    <span className="font-medium">Proposed Change:</span>
                    <pre className="mt-0.5 rounded-sm bg-muted/30 border border-border/50 p-2 text-muted-foreground whitespace-pre-wrap font-mono">
                      {proposal.proposed_change}
                    </pre>
                  </div>
                </div>
              </details>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-sm border border-warning/20 bg-warning/5 px-2 py-1.5">
        <p className="text-metadata text-warning/90 italic">
          Approving an experiment does NOT deploy any strategy change. All changes require Quality Gate validation and manual human review.
        </p>
      </div>
    </div>
  );
}
