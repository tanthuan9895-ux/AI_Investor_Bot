"use client";

import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchStrategyConfig,
  fetchBacktests,
  runBacktest,
  runWalkForward,
  evaluateQualityGate,
  fetchGateReports,
  fetchGateReportDetail,
  reviewGateReport,
  fetchForwardPaper,
  fetchEdgeStudy,
  fetchStrategyExperiments,
  fetchStrategyVersions,
} from "../api/strategy-api";
import type {
  RunBacktestBody,
  RunWalkForwardBody,
  ReviewGateBody,
} from "../api/strategy-api";

// ---------- Strategy Config ----------

export function useStrategyConfig() {
  return useQuery({
    queryKey: ["strategy", "config"],
    queryFn: fetchStrategyConfig,
    staleTime: 5 * 60_000,
  });
}

/** Every stored strategy version with its role and test counts (read-only). */
export function useStrategyVersions() {
  return useQuery({
    queryKey: ["strategy", "versions"],
    queryFn: fetchStrategyVersions,
    staleTime: 60_000,
  });
}

// ---------- Backtests ----------

export function useBacktests(strategyVersion?: number, limit?: number) {
  return useQuery({
    queryKey: ["backtests", strategyVersion, limit],
    queryFn: () => fetchBacktests(strategyVersion, limit),
    placeholderData: keepPreviousData,
  });
}

export function useRunBacktest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RunBacktestBody) => runBacktest(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["backtests"] });
    },
  });
}

export function useRunWalkForward() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RunWalkForwardBody) => runWalkForward(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["backtests"] });
    },
  });
}

// ---------- Quality Gate ----------

export function useEvaluateQualityGate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (strategyVersion?: number) =>
      evaluateQualityGate(strategyVersion),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gate-reports"] });
    },
  });
}

export function useGateReports(limit?: number) {
  return useQuery({
    queryKey: ["gate-reports", limit],
    queryFn: () => fetchGateReports(limit),
  });
}

export function useGateReportDetail(gateId: number | null) {
  return useQuery({
    queryKey: ["gate-reports", "detail", gateId],
    queryFn: () => fetchGateReportDetail(gateId!),
    enabled: gateId !== null,
  });
}

export function useReviewGateReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      gateId,
      body,
    }: {
      gateId: number;
      body: ReviewGateBody;
    }) => reviewGateReport(gateId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gate-reports"] });
    },
  });
}

// ---------- Forward Paper ----------

export function useForwardPaper(strategyVersion?: number, limit?: number) {
  return useQuery({
    queryKey: ["forward-paper", strategyVersion, limit],
    queryFn: () => fetchForwardPaper(strategyVersion, limit),
  });
}

// ---------- Research (read-only) ----------

export function useEdgeStudy() {
  return useQuery({
    queryKey: ["strategy", "edge-study"],
    queryFn: fetchEdgeStudy,
    staleTime: 5 * 60_000,
  });
}

export function useStrategyExperiments(limit = 20) {
  return useQuery({
    queryKey: ["strategy", "experiments", limit],
    queryFn: () => fetchStrategyExperiments(limit),
    staleTime: 60_000,
  });
}
