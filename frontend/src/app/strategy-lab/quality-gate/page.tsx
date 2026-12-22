"use client";

import { useState } from "react";
import { AlertTriangle, CircleCheck, Loader2, ShieldCheck } from "lucide-react";
import { ICON_STROKE } from "@/config/icons";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QualityGatePanel } from "@/features/strategies/components/quality-gate-panel";
import { GateHistoryTable } from "@/features/strategies/components/gate-history-table";
import { useEvaluateQualityGate, useGateReports, useStrategyConfig } from "@/features/strategies/hooks/use-strategies";

const S = ICON_STROKE;
const VERDICT_VI: Record<string, string> = { PASS: "Đạt", FAIL: "Không đạt", INCONCLUSIVE: "Chưa kết luận" };

export default function QualityGatePage() {
  const reportsQ = useGateReports(10);
  const cfg = useStrategyConfig();
  const evaluate = useEvaluateQualityGate();
  const [selected, setSelected] = useState<number | null>(null);

  const reports = reportsQ.data?.reports ?? [];
  const shownId = selected ?? reports[0]?.id ?? null;

  function run() {
    setSelected(null);
    evaluate.mutate(undefined, { onSuccess: (d) => setSelected(d.gate_id) });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cổng chất lượng"
        subtitle="Kiểm tra hệ thống và hiệu quả chạy thử PAPER trước khi bạn cân nhắc bước tiếp theo: đạt, không đạt hoặc chưa kết luận."
        actions={
          <Button onClick={run} disabled={evaluate.isPending}>
            {evaluate.isPending ? <><Loader2 className="size-4 animate-spin" />Đang đánh giá…</>
              : <><ShieldCheck size={16} strokeWidth={S} />Chạy đánh giá{cfg.data ? ` v${cfg.data.version}` : ""}</>}
          </Button>
        }
      />

      {evaluate.isSuccess && (
        <div role="status" className="inline-flex items-center gap-2 text-[13px] c-gain">
          <CircleCheck size={14} strokeWidth={S} />
          Đã tạo báo cáo #{evaluate.data.gate_id} — kết luận: {VERDICT_VI[evaluate.data.overall_status] ?? evaluate.data.overall_status}
        </div>
      )}
      {evaluate.isError && (
        <div role="alert" className="inline-flex items-center gap-2 text-[13px] c-loss">
          <AlertTriangle size={14} strokeWidth={S} />Không chạy được đánh giá. Hãy thử lại.
        </div>
      )}

      {reportsQ.isLoading ? <Skeleton className="h-[320px] w-full rounded-[24px]" /> :
        reportsQ.isError ? null : <QualityGatePanel gateId={shownId} />}

      <GateHistoryTable reports={reports} selectedId={shownId} onSelect={setSelected}
        isLoading={reportsQ.isLoading} isError={reportsQ.isError} retry={() => reportsQ.refetch()} />
    </div>
  );
}
