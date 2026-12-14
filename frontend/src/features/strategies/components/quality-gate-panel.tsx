"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { formatPercent, formatNumber, formatPnl, formatRR, formatRelativeTime } from "@/lib/formatters";
import {
  useGateReportDetail,
  useReviewGateReport,
} from "../hooks/use-strategies";
import type { QualityGateDetail } from "@/types";
import {
  ShieldCheck,
  ShieldX,
  ShieldQuestion,
  CheckCircle2,
  XCircle,
  MinusCircle,
  AlertTriangle,
  HelpCircle,
  ClipboardCheck,
  BarChart3,
  MessageSquare,
  User,
  Loader2,
} from "lucide-react";
import { cn } from "cn";

// ---------- Thresholds (display only) ----------
const THRESHOLDS = {
  profit_factor: { min: 1.2, label: "Profit Factor" },
  max_drawdown_pct: { max: 10, label: "Max Drawdown" },
  closed_trades: { min: 50, label: "Closed Trades" },
  forward_paper_days: { min: 90, label: "Forward Paper Days" },
  regimes_min: { min: 2, label: "Regimes Covered" },
};

// ---------- Overall Status Badge — THE MOST IMPORTANT VISUAL ----------
function OverallStatusBadge({ status }: { status: "PASS" | "FAIL" | "INCONCLUSIVE" }) {
  const styles = {
    PASS: "bg-success/10 border-success/30 text-success",
    FAIL: "bg-danger/10 border-danger/30 text-danger",
    INCONCLUSIVE: "bg-warning/10 border-warning/30 text-warning",
  };
  const icons = {
    PASS: ShieldCheck,
    FAIL: ShieldX,
    INCONCLUSIVE: ShieldQuestion,
  };
  const descriptions = {
    PASS: "All quality gate checks passed",
    FAIL: "One or more quality gate checks failed",
    INCONCLUSIVE: "Insufficient evidence to determine pass or fail",
  };
  const Icon = icons[status];
  return (
    <div className={cn("flex items-center gap-3 rounded-md border px-4 py-2.5", styles[status])}>
      <Icon className="size-7" />
      <div>
        <span className="text-page-title font-bold">{status}</span>
        <p className="text-metadata opacity-80">{descriptions[status]}</p>
      </div>
    </div>
  );
}

// ---------- Check Status Icon ----------
function CheckIcon({ status }: { status: string }) {
  const upper = status.toUpperCase();
  if (upper === "PASS") return <CheckCircle2 className="size-3.5 text-success" />;
  if (upper === "FAIL") return <XCircle className="size-3.5 text-danger" />;
  if (upper === "SKIP") return <MinusCircle className="size-3.5 text-muted-foreground" />;
  return <HelpCircle className="size-3.5 text-warning" />;
}

// ---------- Metric Row in dense table format ----------
function MetricRow({
  label,
  actual,
  threshold,
  passed,
  unit,
  invertComparison,
}: {
  label: string;
  actual: string;
  threshold: string;
  passed: boolean;
  unit?: string;
  invertComparison?: boolean;
}) {
  return (
    <tr className="border-b border-border/20 last:border-0 h-6">
      <td className="py-0 pr-2">
        <div className="flex items-center gap-1.5">
          {passed ? <CheckCircle2 className="size-3 text-success" /> : <XCircle className="size-3 text-danger" />}
          <span className="text-metadata">{label}</span>
        </div>
      </td>
      <td className={cn("py-0 pr-2 text-right font-data text-metadata font-semibold", passed ? "text-foreground" : "text-danger")}>
        {actual}{unit ?? ""}
      </td>
      <td className="py-0 pr-2 text-right font-data text-metadata text-muted-foreground">
        {invertComparison ? "<=" : ">="} {threshold}{unit ?? ""}
      </td>
      <td className="py-0 w-5 text-center">
        {passed ? <CheckCircle2 className="size-3 text-success inline" /> : <XCircle className="size-3 text-danger inline" />}
      </td>
    </tr>
  );
}

// ---------- Review Dialog ----------
function ReviewDialog({
  gateId,
  open,
  onOpenChange,
}: {
  gateId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [decision, setDecision] = useState<string>("");
  const [note, setNote] = useState("");
  const reviewMutation = useReviewGateReport();

  function handleSubmit() {
    if (!decision) return;
    reviewMutation.mutate(
      {
        gateId,
        body: {
          decision,
          reviewed_by: "ui_operator",
          note: note || undefined,
        },
      },
      {
        onSuccess: () => {
          onOpenChange(false);
          setDecision("");
          setNote("");
        },
      },
    );
  }

  const decisions = [
    { value: "CONTINUE_PAPER", label: "Continue Paper", desc: "Keep paper trading, gather more data", color: "border-warning/40 bg-warning/5 hover:bg-warning/10", activeColor: "border-warning bg-warning/20" },
    { value: "CONSIDER_LIVE", label: "Consider Live", desc: "Flag for live trading review (manual step)", color: "border-success/40 bg-success/5 hover:bg-success/10", activeColor: "border-success bg-success/20" },
    { value: "REJECT", label: "Reject", desc: "Strategy does not meet requirements", color: "border-danger/40 bg-danger/5 hover:bg-danger/10", activeColor: "border-danger bg-danger/20" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Review Quality Gate Report</DialogTitle>
          <DialogDescription>
            Select a decision. This does NOT automatically deploy anything.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          {decisions.map((d) => (
            <button
              key={d.value}
              type="button"
              className={cn("w-full text-left rounded-md border p-2 transition-colors", decision === d.value ? d.activeColor : d.color)}
              onClick={() => setDecision(d.value)}
            >
              <span className="text-caption font-medium">{d.label}</span>
              <p className="text-metadata text-muted-foreground">{d.desc}</p>
            </button>
          ))}
        </div>
        <div className="space-y-1">
          <label className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">Note (optional)</label>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Additional context..." className="h-7 text-caption" />
        </div>
        <DialogFooter>
          <Button size="sm" onClick={handleSubmit} disabled={!decision || reviewMutation.isPending}>
            {reviewMutation.isPending ? (<><Loader2 className="size-3 animate-spin" /> Submitting...</>) : "Submit Review"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Main Panel ----------
interface QualityGatePanelProps {
  gateId: number | null;
}

export function QualityGatePanel({ gateId }: QualityGatePanelProps) {
  const { data: report, isLoading, isError, refetch } = useGateReportDetail(gateId);
  const [reviewOpen, setReviewOpen] = useState(false);

  if (gateId === null) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <EmptyState icon={ShieldQuestion} title="No quality gate report selected" description="Run a quality gate evaluation or select a report from the history table." />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-card p-3 space-y-3">
        <Skeleton className="h-14 w-full" />
        <div className="grid md:grid-cols-2 gap-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !report) {
    return (
      <div className="rounded-md border border-border bg-card p-3">
        <ErrorState title="Failed to load report" onRetry={() => refetch()} />
      </div>
    );
  }

  const tm = report.trading_metrics;
  const regimesCount = tm.regimes_covered ? tm.regimes_covered.split(",").filter(Boolean).length : 0;
  const isReviewed = report.review?.decision !== null;

  return (
    <div className="rounded-md border border-border bg-card p-3 space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <ClipboardCheck className="size-3.5 text-muted-foreground" />
        <span className="text-metadata font-medium uppercase tracking-wider text-muted-foreground">
          Quality Gate Report #{report.id}
        </span>
        <span className="text-metadata text-muted-foreground ml-auto">
          v{report.strategy_version} &mdash; {formatRelativeTime(report.created_at)}
        </span>
      </div>

      {/* Overall Status — Large visual */}
      <OverallStatusBadge status={report.overall_status} />

      {/* Warning */}
      <div className="flex items-start gap-2 rounded-sm border border-warning/20 bg-warning/5 px-2 py-1.5">
        <AlertTriangle className="size-3.5 text-warning shrink-0 mt-0.5" />
        <p className="text-metadata text-warning/90 italic">
          No automatic transition to LIVE. PASS does not guarantee future profitability. All decisions require manual human review.
        </p>
      </div>

      {/* Two-track layout: System (left) + Trading (right) */}
      <div className="grid md:grid-cols-2 gap-3">
        {/* Track 1: System Validation */}
        <div className="rounded-sm border border-border/50 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" />
              <span className="text-metadata font-medium uppercase tracking-wider">System Validation</span>
            </div>
            <span className={cn(
              "font-data text-metadata font-medium",
              report.system_status.toUpperCase() === "PASS" ? "text-success" :
              report.system_status.toUpperCase() === "FAIL" ? "text-danger" : "text-warning"
            )}>
              {report.system_status}
            </span>
          </div>

          {/* Progress */}
          <div className="flex justify-between text-metadata text-muted-foreground">
            <span>Checks passed</span>
            <span className="font-data">
              {report.system_checks.filter((c) => c.status.toUpperCase() === "PASS").length} / {report.system_checks.length}
            </span>
          </div>
          <div className="h-1 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-success transition-all"
              style={{ width: `${report.system_checks.length > 0 ? (report.system_checks.filter((c) => c.status.toUpperCase() === "PASS").length / report.system_checks.length) * 100 : 0}%` }}
            />
          </div>

          {/* Individual checks — compact 24px rows */}
          <div className="max-h-52 overflow-y-auto space-y-0">
            {report.system_checks.map((check, idx) => (
              <div key={idx} className="flex items-center justify-between h-6 border-b border-border/10 last:border-0">
                <div className="flex items-center gap-1.5">
                  <CheckIcon status={check.status} />
                  <span className="text-metadata">{check.check_name}</span>
                  {check.category && (
                    <span className="text-[8px] text-muted-foreground">[{check.category}]</span>
                  )}
                </div>
                {check.details && (
                  <span className="text-[8px] text-muted-foreground max-w-[100px] truncate">{check.details}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Track 2: Trading Performance — dense table */}
        <div className="rounded-sm border border-border/50 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="size-3.5" />
              <span className="text-metadata font-medium uppercase tracking-wider">Trading Performance</span>
            </div>
            <span className={cn(
              "font-data text-metadata font-medium",
              report.trading_status.toUpperCase() === "PASS" ? "text-success" :
              report.trading_status.toUpperCase() === "FAIL" ? "text-danger" : "text-warning"
            )}>
              {report.trading_status}
            </span>
          </div>

          {/* Dense metrics table: label | actual | threshold | pass/fail */}
          <table className="w-full">
            <tbody>
              <MetricRow label={THRESHOLDS.closed_trades.label} actual={formatNumber(tm.closed_trades)} threshold={String(THRESHOLDS.closed_trades.min)} passed={tm.closed_trades >= THRESHOLDS.closed_trades.min} />
              <MetricRow label={THRESHOLDS.profit_factor.label} actual={tm.profit_factor !== null ? tm.profit_factor.toFixed(2) : "--"} threshold={String(THRESHOLDS.profit_factor.min)} passed={tm.profit_factor !== null && tm.profit_factor >= THRESHOLDS.profit_factor.min} />
              <MetricRow label={THRESHOLDS.max_drawdown_pct.label} actual={tm.max_drawdown_pct !== null ? Math.abs(tm.max_drawdown_pct).toFixed(2) : "--"} threshold={String(THRESHOLDS.max_drawdown_pct.max)} passed={tm.max_drawdown_pct !== null && Math.abs(tm.max_drawdown_pct) <= THRESHOLDS.max_drawdown_pct.max} unit="%" invertComparison />
              <MetricRow label="Expectancy" actual={formatRR(tm.expectancy_r)} threshold="0.0R" passed={tm.expectancy_r !== null && tm.expectancy_r > 0} />
              <MetricRow label={THRESHOLDS.forward_paper_days.label} actual={String(tm.forward_paper_days)} threshold={String(THRESHOLDS.forward_paper_days.min)} passed={tm.forward_paper_days >= THRESHOLDS.forward_paper_days.min} />
              <MetricRow label={THRESHOLDS.regimes_min.label} actual={String(regimesCount)} threshold={String(THRESHOLDS.regimes_min.min)} passed={regimesCount >= THRESHOLDS.regimes_min.min} />
              <tr className="h-6">
                <td className="py-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    {tm.sample_sufficient ? <CheckCircle2 className="size-3 text-success" /> : <XCircle className="size-3 text-danger" />}
                    <span className="text-metadata">Sample Sufficient</span>
                  </div>
                </td>
                <td className={cn("py-0 pr-2 text-right font-data text-metadata font-semibold", tm.sample_sufficient ? "text-success" : "text-danger")}>
                  {tm.sample_sufficient ? "Yes" : "No"}
                </td>
                <td />
                <td className="py-0 w-5 text-center">
                  {tm.sample_sufficient ? <CheckCircle2 className="size-3 text-success inline" /> : <XCircle className="size-3 text-danger inline" />}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Additional metrics */}
          <div className="border-t border-border/30 pt-1.5 space-y-0">
            <div className="flex justify-between h-5 items-center text-metadata">
              <span className="text-muted-foreground">Win Rate</span>
              <span className="font-data font-medium">{tm.win_rate !== null ? formatPercent(tm.win_rate) : "--"}</span>
            </div>
            <div className="flex justify-between h-5 items-center text-metadata">
              <span className="text-muted-foreground">Net PnL</span>
              <span className="font-data font-medium">{formatPnl(tm.net_pnl)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Review Section */}
      {isReviewed ? (
        <div className="rounded-sm border border-border/50 p-2.5 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <MessageSquare className="size-3.5" />
            <span className="text-metadata font-medium uppercase tracking-wider">Review Decision</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn(
              "font-data text-caption font-bold px-2 py-0.5 rounded-sm",
              report.review.decision === "CONSIDER_LIVE" ? "bg-success/10 text-success" :
              report.review.decision === "CONTINUE_PAPER" ? "bg-warning/10 text-warning" :
              "bg-danger/10 text-danger"
            )}>
              {report.review.decision}
            </span>
            {report.review.reviewed_by && (
              <span className="text-metadata text-muted-foreground flex items-center gap-1">
                <User className="size-3" /> {report.review.reviewed_by}
              </span>
            )}
            {report.review.reviewed_at && (
              <span className="text-metadata text-muted-foreground">{formatRelativeTime(report.review.reviewed_at)}</span>
            )}
          </div>
          {report.review.note && (
            <p className="text-metadata text-muted-foreground italic border-l-2 border-border pl-2">{report.review.note}</p>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-sm border border-border/50 p-2.5">
          <div>
            <span className="text-caption font-medium">Not Yet Reviewed</span>
            <p className="text-metadata text-muted-foreground">A human must review and decide the next step.</p>
          </div>
          <Button size="sm" className="h-7 text-caption" onClick={() => setReviewOpen(true)}>Review</Button>
        </div>
      )}

      {/* Report text */}
      {report.report_text && (
        <details className="rounded-sm border border-border/50 p-2.5">
          <summary className="text-metadata font-medium cursor-pointer text-muted-foreground">Full Report Text</summary>
          <pre className="mt-1.5 text-metadata text-muted-foreground whitespace-pre-wrap font-mono leading-relaxed">{report.report_text}</pre>
        </details>
      )}

      <ReviewDialog gateId={gateId} open={reviewOpen} onOpenChange={setReviewOpen} />
    </div>
  );
}
