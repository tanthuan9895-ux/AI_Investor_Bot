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
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Experiments"
        subtitle="Strategy proposals currently in testing status"
      />

      {isLoading && (
        <div className="glass-panel p-5 space-y-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}

      {isError && (
        <div className="glass-panel p-5">
          <ErrorState title="Failed to load experiments" onRetry={() => refetch()} />
        </div>
      )}

      {!isLoading && !isError && proposals.length === 0 && (
        <div className="glass-panel p-5">
          <EmptyState
            icon={FlaskConical}
            title="No active experiments"
            description="Proposals promoted to TESTING status will appear here."
          />
        </div>
      )}

      {proposals.length > 0 && (
        <div className="space-y-4">
          {proposals.map((proposal) => (
            <div key={proposal.id} className="glass-panel p-5">
              <div className="flex items-center gap-2 mb-3">
                <FlaskConical className="size-3.5 text-[var(--accent-violet)]" />
                <span className="text-[13px] font-medium text-[var(--text-primary)]">{proposal.title}</span>
                <StatusBadge status={proposal.status} size="sm" />
              </div>
              <p className="text-[12px] text-[var(--text-secondary)]">{proposal.description}</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-1 mt-3 text-[11px]">
                <div className="flex justify-between h-6 items-center">
                  <span className="text-[var(--text-muted)]">Change Type</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">{proposal.change_type}</span>
                </div>
                <div className="flex justify-between h-6 items-center">
                  <span className="text-[var(--text-muted)]">Sample</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">{proposal.sample_size}</span>
                </div>
                <div className="flex justify-between h-6 items-center">
                  <span className="text-[var(--text-muted)]">Created</span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">{formatRelativeTime(proposal.created_at)}</span>
                </div>
                {proposal.reviewed_by && (
                  <div className="flex justify-between h-6 items-center">
                    <span className="text-[var(--text-muted)]">Reviewed By</span>
                    <span className="font-mono font-medium text-[var(--text-primary)]">{proposal.reviewed_by}</span>
                  </div>
                )}
              </div>
              <details className="mt-3">
                <summary className="text-[11px] text-[var(--text-muted)] cursor-pointer hover:text-[var(--text-secondary)]">View rationale & change</summary>
                <div className="mt-2 space-y-2 text-[12px]">
                  <div>
                    <span className="font-medium text-[var(--text-secondary)]">Rationale:</span>
                    <p className="text-[var(--text-tertiary)] mt-0.5">{proposal.rationale}</p>
                  </div>
                  <div>
                    <span className="font-medium text-[var(--text-secondary)]">Proposed Change:</span>
                    <pre className="mt-1 rounded-lg bg-[var(--bg-deepest)] border border-[var(--border-subtle)] p-4 text-[var(--text-tertiary)] whitespace-pre-wrap font-mono text-[12px]">
                      {proposal.proposed_change}
                    </pre>
                  </div>
                </div>
              </details>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-lg bg-[var(--caution-muted)]/20 border border-[var(--caution)]/20 px-4 py-3">
        <p className="text-[12px] text-[var(--caution)] italic">
          Approving an experiment does NOT deploy any strategy change. All changes require Quality Gate validation and manual human review.
        </p>
      </div>
    </div>
  );
}
