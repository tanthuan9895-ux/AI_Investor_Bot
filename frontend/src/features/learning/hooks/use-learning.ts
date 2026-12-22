"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchLearningRuns,
  fetchLearningRunDetail,
  triggerLearningRun,
  fetchPerformance,
  fetchPerformanceComparison,
  fetchInsights,
  fetchOutcomes,
  fetchProposals,
  approveProposal,
  rejectProposal,
  fetchExperiments,
  fetchEdgeStudy,
} from "../api/learning-api";
import type { ProposalReviewBody } from "../api/learning-api";

// ---------- Learning Runs ----------

export function useLearningRuns(limit?: number) {
  return useQuery({
    queryKey: ["learning", "runs", limit],
    queryFn: () => fetchLearningRuns(limit),
  });
}

export function useLearningRunDetail(runId: number) {
  return useQuery({
    queryKey: ["learning", "runs", runId],
    queryFn: () => fetchLearningRunDetail(runId),
    enabled: runId > 0,
  });
}

// ---------- Trigger Learning Run ----------

export function useTriggerLearning() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (type: "daily" | "weekly" | "monthly") =>
      triggerLearningRun(type),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning"] });
    },
  });
}

// ---------- Performance ----------

export function usePerformance(population?: string, symbol?: string) {
  return useQuery({
    queryKey: ["learning", "performance", population, symbol],
    queryFn: () => fetchPerformance(population, symbol),
  });
}

export function usePerformanceComparison() {
  return useQuery({
    queryKey: ["learning", "performance", "compare"],
    queryFn: fetchPerformanceComparison,
  });
}

// ---------- Insights ----------

export function useInsights(params?: {
  run_id?: number;
  category?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["learning", "insights", params],
    queryFn: () => fetchInsights(params),
  });
}

// ---------- Outcomes ----------

export function useOutcomes(params?: {
  population?: string;
  symbol?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["learning", "outcomes", params],
    queryFn: () => fetchOutcomes(params),
  });
}

// ---------- Proposals ----------

export function useProposals(status?: string, limit?: number) {
  return useQuery({
    queryKey: ["learning", "proposals", status, limit],
    queryFn: () => fetchProposals(status, limit),
  });
}

export function useApproveProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ProposalReviewBody }) =>
      approveProposal(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning", "proposals"] });
    },
  });
}

export function useRejectProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ProposalReviewBody }) =>
      rejectProposal(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning", "proposals"] });
    },
  });
}

// ---------- Experiments + edge study (read-only) ----------

export function useLearningExperiments() {
  return useQuery({
    queryKey: ["learning", "experiments", "summary"],
    queryFn: fetchExperiments,
    refetchInterval: 300_000,
  });
}

export function useEdgeStudy() {
  return useQuery({
    queryKey: ["learning", "edge-study"],
    queryFn: fetchEdgeStudy,
  });
}
