"use client";

import { PageHeader } from "@/components/layout/page-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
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
        <Card>
          <CardContent className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </CardContent>
        </Card>
      )}

      {isError && (
        <Card>
          <CardContent>
            <ErrorState
              title="Failed to load experiments"
              onRetry={() => refetch()}
            />
          </CardContent>
        </Card>
      )}

      {!isLoading && !isError && proposals.length === 0 && (
        <Card>
          <CardContent>
            <EmptyState
              icon={FlaskConical}
              title="No active experiments"
              description="Proposals promoted to TESTING status will appear here. Approving an experiment does not deploy a strategy."
            />
          </CardContent>
        </Card>
      )}

      {proposals.length > 0 && (
        <div className="space-y-3">
          {proposals.map((proposal) => (
            <Card key={proposal.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <FlaskConical className="size-4" />
                  {proposal.title}
                  <StatusBadge status={proposal.status} size="sm" />
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {proposal.description}
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground">Change Type</span>
                    <p className="font-medium">{proposal.change_type}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Sample Size</span>
                    <p className="font-medium">{proposal.sample_size}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Created</span>
                    <p className="font-medium">
                      {formatRelativeTime(proposal.created_at)}
                    </p>
                  </div>
                  {proposal.reviewed_by && (
                    <div>
                      <span className="text-muted-foreground">
                        Reviewed By
                      </span>
                      <p className="font-medium">{proposal.reviewed_by}</p>
                    </div>
                  )}
                </div>
                <details className="pt-1">
                  <summary className="text-xs text-muted-foreground cursor-pointer">
                    View rationale & proposed change
                  </summary>
                  <div className="mt-2 space-y-2 text-xs">
                    <div>
                      <span className="font-medium">Rationale:</span>
                      <p className="text-muted-foreground">
                        {proposal.rationale}
                      </p>
                    </div>
                    <div>
                      <span className="font-medium">Proposed Change:</span>
                      <pre className="mt-1 rounded-md bg-muted p-2 text-muted-foreground whitespace-pre-wrap font-mono">
                        {proposal.proposed_change}
                      </pre>
                    </div>
                  </div>
                </details>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="rounded-md border border-warning/20 bg-warning/5 px-3 py-2">
        <p className="text-xs text-warning/90">
          Approving an experiment promotes it for testing. It does NOT deploy
          any strategy change. All strategy changes require separate Quality
          Gate validation and manual human review.
        </p>
      </div>
    </div>
  );
}
