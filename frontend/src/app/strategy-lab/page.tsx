"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { StrategyConfigCard } from "@/features/strategies/components/strategy-config-card";
import { BacktestTable } from "@/features/strategies/components/backtest-table";
import { BacktestForm } from "@/features/strategies/components/backtest-form";
import { QualityGatePanel } from "@/features/strategies/components/quality-gate-panel";
import { ForwardPaperChart } from "@/features/strategies/components/forward-paper-chart";
import { useGateReports, useEvaluateQualityGate } from "@/features/strategies/hooks/use-strategies";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Loader2 } from "lucide-react";

export default function StrategyLabPage() {
  const [activeTab, setActiveTab] = useState("backtests");
  const { data: reportsData } = useGateReports(1);
  const evaluateMutation = useEvaluateQualityGate();

  const latestReport = reportsData?.reports?.[0] ?? null;
  const displayGateId = latestReport?.id ?? null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Khám phá chiến lược"
        subtitle="Cấu hình chiến lược, backtest, cổng chất lượng và chạy thử tiền ảo"
      />

      <StrategyConfigCard />

      <Tabs
        value={activeTab}
        onValueChange={(val: string | number | null) => setActiveTab(String(val))}
      >
        <TabsList>
          <TabsTrigger value="backtests">Backtests</TabsTrigger>
          <TabsTrigger value="quality-gate">Quality Gate</TabsTrigger>
          <TabsTrigger value="forward-paper">Forward Paper</TabsTrigger>
        </TabsList>

        <TabsContent value="backtests">
          <div className="flex flex-col gap-6 mt-3">
            <BacktestForm />
            <BacktestTable />
          </div>
        </TabsContent>

        <TabsContent value="quality-gate">
          <div className="flex flex-col gap-6 mt-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-3.5 text-[var(--text-muted)]" />
                <span className="label-text">Quality Gate Evaluation</span>
              </div>
              <Button
                size="sm"
                className="h-7 text-[13px]"
                onClick={() => evaluateMutation.mutate(undefined)}
                disabled={evaluateMutation.isPending}
              >
                {evaluateMutation.isPending ? (
                  <><Loader2 className="size-3 animate-spin" /> Evaluating...</>
                ) : (
                  "Run Quality Gate"
                )}
              </Button>
            </div>

            {evaluateMutation.isSuccess && (
              <p className="text-[11px] text-[var(--profit)]">
                Evaluation completed. Gate ID: {evaluateMutation.data.gate_id}
              </p>
            )}

            <QualityGatePanel gateId={displayGateId} />
          </div>
        </TabsContent>

        <TabsContent value="forward-paper">
          <div className="mt-3">
            <ForwardPaperChart />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
