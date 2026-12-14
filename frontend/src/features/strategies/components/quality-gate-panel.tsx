"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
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
import {
  ShieldCheck,
  ShieldX,
  ShieldQuestion,
  CheckCircle2,
  XCircle,
  MinusCircle,
  HelpCircle,
  ClipboardCheck,
  BarChart3,
  MessageSquare,
  User,
  Loader2,
} from "lucide-react";

// ---------- Thresholds (display only) ----------
const THRESHOLDS = {
  profit_factor: { min: 1.2, label: "Profit Factor" },
  max_drawdown_pct: { max: 10, label: "Max Drawdown" },
  closed_trades: { min: 50, label: "Closed Trades" },
  forward_paper_days: { min: 90, label: "Forward Paper Days" },
  regimes_min: { min: 2, label: "Regimes Covered" },
};

// ---------- Overall Status Badge -- THE HERO COMPONENT ----------
function OverallStatusBadge({ status }: { status: "PASS" | "FAIL" | "INCONCLUSIVE" }) {
  const styles = {
    PASS: "bg-[var(--profit-muted)] text-[var(--profit)] border-[var(--profit)]/20 glow-profit",
    FAIL: "bg-[var(--loss-muted)] text-[var(--loss)] border-[var(--loss)]/20",
    INCONCLUSIVE: "bg-[var(--caution-muted)] text-[var(--caution)] border-[var(--caution)]/20",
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
    <div className={cn("flex items-center justify-center gap-3 rounded-lg border px-5 py-4", styles[status])}>
      <Icon className="size-7" />
      <div>
        <span className="text-[24px] font-bold">{status}</span>
        <p className="text-[12px] opacity-80">{descriptions[status]}</p>
      </div>
    </div>
  );
}

// ---------- Check Status Icon ----------
function CheckIcon({ status }: { status: string }) {
  const upper = status.toUpperCase();
  if (upper === "PASS") return <CheckCircle2 className="size-3.5 text-[var(--profit)]" />;
  if (upper === "FAIL") return <XCircle className="size-3.5 text-[var(--loss)]" />;
  if (upper === "SKIP") return <MinusCircle className="size-3.5 text-[var(--text-muted)]" />;
  return <HelpCircle className="size-3.5 text-[var(--caution)]" />;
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
    <tr className="border-b border-[var(--border-subtle)]/30 last:border-0 h-7">
      <td className="py-0 pr-2">
        <div className="flex items-center gap-1.5">
          {passed ? <CheckCircle2 className="size-3 text-[var(--profit)]" /> : <XCircle className="size-3 text-[var(--loss)]" />}
          <span className="text-[11px] text-[var(--text-secondary)]">{label}</span>
        </div>
      </td>
      <td className={cn("py-0 pr-2 text-right font-mono text-[12px] font-semibold", passed ? "text-[var(--text-primary)]" : "text-[var(--loss)]")}>
        {actual}{unit ?? ""}
      </td>
      <td className="py-0 pr-2 text-right font-mono text-[12px] text-[var(--text-muted)]">
        {invertComparison ? "<=" : ">="} {threshold}{unit ?? ""}
      </td>
      <td className="py-0 w-5 text-center">
        {passed ? <CheckCircle2 className="size-3 text-[var(--profit)] inline" /> : <XCircle className="size-3 text-[var(--loss)] inline" />}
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
    { value: "CONTINUE_PAPER", label: "Continue Paper", desc: "Keep paper trading, gather more data", color: "border-[var(--caution)]/40 bg-[var(--caution-muted)] hover:bg-[var(--caution-muted)]/80", activeColor: "border-[var(--caution)] bg-[var(--caution-muted)]" },
    { value: "CONSIDER_LIVE", label: "Consider Live", desc: "Flag for live trading review (manual step)", color: "border-[var(--profit)]/40 bg-[var(--profit-muted)] hover:bg-[var(--profit-muted)]/80", activeColor: "border-[var(--profit)] bg-[var(--profit-muted)]" },
    { value: "REJECT", label: "Reject", desc: "Strategy does not meet requirements", color: "border-[var(--loss)]/40 bg-[var(--loss-muted)] hover:bg-[var(--loss-muted)]/80", activeColor: "border-[var(--loss)] bg-[var(--loss-muted)]" },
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
              className={cn("w-full text-left rounded-lg border p-3 transition-colors", decision === d.value ? d.activeColor : d.color)}
              onClick={() => setDecision(d.value)}
            >
              <span className="text-[13px] font-medium text-[var(--text-primary)]">{d.label}</span>
              <p className="text-[11px] text-[var(--text-secondary)]">{d.desc}</p>
            </button>
          ))}
        </div>
        <div className="space-y-1">
          <label className="label-text">Note (optional)</label>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Additional context..." className="h-7 text-[13px]" />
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
      <div className="glass-panel p-5">
        <EmptyState icon={ShieldQuestion} title="No quality gate report selected" description="Run a quality gate evaluation or select a report from the history table." />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="glass-panel p-5 space-y-4">
        <Skeleton className="h-16 w-full" />
        <div className="grid md:grid-cols-2 gap-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !report) {
    return (
      <div className="glass-panel p-5">
        <ErrorState title="Failed to load report" onRetry={() => refetch()} />
      </div>
    );
  }

  const tm = report.trading_metrics;
  const regimesCount = tm.regimes_covered ? tm.regimes_covered.split(",").filter(Boolean).length : 0;
  const isReviewed = report.review?.decision !== null;

  return (
    <div className="glass-panel p-5 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-2">
        <ClipboardCheck className="size-3.5 text-[var(--text-muted)]" />
        <span className="label-text">
          Quality Gate Report #{report.id}
        </span>
        <span className="text-[11px] text-[var(--text-muted)] ml-auto">
          v{report.strategy_version} &mdash; {formatRelativeTime(report.created_at)}
        </span>
      </div>

      {/* Overall Status -- Large visual hero */}
      <OverallStatusBadge status={report.overall_status} />

      {/* Warning banner */}
      <div className="glass-panel bg-[var(--bg-elevated)] p-4">
        <p className="text-[12px] text-[var(--text-tertiary)] italic">
          No automatic transition to LIVE. PASS does not guarantee future profitability. All decisions require manual human review.
        </p>
      </div>

      {/* Two-column layout: System + Trading */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* Track 1: System Validation */}
        <div className="rounded-lg border border-[var(--border-subtle)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-[var(--text-secondary)]" />
              <span className="label-text">System Validation</span>
            </div>
            <span className={cn(
              "font-mono text-[11px] font-medium",
              report.system_status.toUpperCase() === "PASS" ? "text-[var(--profit)]" :
              report.system_status.toUpperCase() === "FAIL" ? "text-[var(--loss)]" : "text-[var(--caution)]"
            )}>
              {report.system_status}
            </span>
          </div>

          {/* Progress */}
          <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
            <span>Checks passed</span>
            <span className="font-mono">
              {report.system_checks.filter((c) => c.status.toUpperCase() === "PASS").length} / {report.system_checks.length}
            </span>
          </div>
          <div className="h-1 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--profit)] transition-all"
              style={{ width: `${report.system_checks.length > 0 ? (report.system_checks.filter((c) => c.status.toUpperCase() === "PASS").length / report.system_checks.length) * 100 : 0}%` }}
            />
          </div>

          {/* Individual checks */}
          <div className="max-h-52 overflow-y-auto space-y-0">
            {report.system_checks.map((check, idx) => (
              <div key={idx} className="flex items-center justify-between h-7 border-b border-[var(--border-subtle)]/20 last:border-0">
                <div className="flex items-center gap-1.5">
                  <CheckIcon status={check.status} />
                  <span className="text-[11px] text-[var(--text-secondary)]">{check.check_name}</span>
                  {check.category && (
                    <span className="text-[9px] text-[var(--text-muted)]">[{check.category}]</span>
                  )}
                </div>
                {check.details && (
                  <span className="text-[9px] text-[var(--text-muted)] max-w-[100px] truncate">{check.details}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Track 2: Trading Performance */}
        <div className="rounded-lg border border-[var(--border-subtle)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="size-3.5 text-[var(--text-secondary)]" />
              <span className="label-text">Trading Performance</span>
            </div>
            <span className={cn(
              "font-mono text-[11px] font-medium",
              report.trading_status.toUpperCase() === "PASS" ? "text-[var(--profit)]" :
              report.trading_status.toUpperCase() === "FAIL" ? "text-[var(--loss)]" : "text-[var(--caution)]"
            )}>
              {report.trading_status}
            </span>
          </div>

          {/* Dense metrics table */}
          <table className="w-full">
            <tbody>
              <MetricRow label={THRESHOLDS.closed_trades.label} actual={formatNumber(tm.closed_trades)} threshold={String(THRESHOLDS.closed_trades.min)} passed={tm.closed_trades >= THRESHOLDS.closed_trades.min} />
              <MetricRow label={THRESHOLDS.profit_factor.label} actual={tm.profit_factor !== null ? tm.profit_factor.toFixed(2) : "--"} threshold={String(THRESHOLDS.profit_factor.min)} passed={tm.profit_factor !== null && tm.profit_factor >= THRESHOLDS.profit_factor.min} />
              <MetricRow label={THRESHOLDS.max_drawdown_pct.label} actual={tm.max_drawdown_pct !== null ? Math.abs(tm.max_drawdown_pct).toFixed(2) : "--"} threshold={String(THRESHOLDS.max_drawdown_pct.max)} passed={tm.max_drawdown_pct !== null && Math.abs(tm.max_drawdown_pct) <= THRESHOLDS.max_drawdown_pct.max} unit="%" invertComparison />
              <MetricRow label="Expectancy" actual={formatRR(tm.expectancy_r)} threshold="0.0R" passed={tm.expectancy_r !== null && tm.expectancy_r > 0} />
              <MetricRow label={THRESHOLDS.forward_paper_days.label} actual={String(tm.forward_paper_days)} threshold={String(THRESHOLDS.forward_paper_days.min)} passed={tm.forward_paper_days >= THRESHOLDS.forward_paper_days.min} />
              <MetricRow label={THRESHOLDS.regimes_min.label} actual={String(regimesCount)} threshold={String(THRESHOLDS.regimes_min.min)} passed={regimesCount >= THRESHOLDS.regimes_min.min} />
              <tr className="h-7">
                <td className="py-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    {tm.sample_sufficient ? <CheckCircle2 className="size-3 text-[var(--profit)]" /> : <XCircle className="size-3 text-[var(--loss)]" />}
                    <span className="text-[11px] text-[var(--text-secondary)]">Sample Sufficient</span>
                  </div>
                </td>
                <td className={cn("py-0 pr-2 text-right font-mono text-[12px] font-semibold", tm.sample_sufficient ? "text-[var(--profit)]" : "text-[var(--loss)]")}>
                  {tm.sample_sufficient ? "Yes" : "No"}
                </td>
                <td />
                <td className="py-0 w-5 text-center">
                  {tm.sample_sufficient ? <CheckCircle2 className="size-3 text-[var(--profit)] inline" /> : <XCircle className="size-3 text-[var(--loss)] inline" />}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Additional metrics */}
          <div className="border-t border-[var(--border-subtle)]/30 pt-2 space-y-0">
            <div className="flex justify-between h-6 items-center text-[11px]">
              <span className="text-[var(--text-muted)]">Win Rate</span>
              <span className="font-mono font-medium text-[var(--text-primary)]">{tm.win_rate !== null ? formatPercent(tm.win_rate) : "--"}</span>
            </div>
            <div className="flex justify-between h-6 items-center text-[11px]">
              <span className="text-[var(--text-muted)]">Net PnL</span>
              <span className="font-mono font-medium text-[var(--text-primary)]">{formatPnl(tm.net_pnl)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Review Section */}
      {isReviewed ? (
        <div className="rounded-lg border border-[var(--border-subtle)] p-4 space-y-2">
          <div className="flex items-center gap-1.5">
            <MessageSquare className="size-3.5 text-[var(--text-secondary)]" />
            <span className="label-text">Review Decision</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn(
              "font-mono text-[13px] font-bold px-2 py-0.5 rounded-lg",
              report.review.decision === "CONSIDER_LIVE" ? "bg-[var(--profit-muted)] text-[var(--profit)]" :
              report.review.decision === "CONTINUE_PAPER" ? "bg-[var(--caution-muted)] text-[var(--caution)]" :
              "bg-[var(--loss-muted)] text-[var(--loss)]"
            )}>
              {report.review.decision}
            </span>
            {report.review.reviewed_by && (
              <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                <User className="size-3" /> {report.review.reviewed_by}
              </span>
            )}
            {report.review.reviewed_at && (
              <span className="text-[11px] text-[var(--text-muted)]">{formatRelativeTime(report.review.reviewed_at)}</span>
            )}
          </div>
          {report.review.note && (
            <p className="text-[11px] text-[var(--text-muted)] italic border-l-2 border-[var(--border-subtle)] pl-2">{report.review.note}</p>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] p-4">
          <div>
            <span className="text-[13px] font-medium text-[var(--text-primary)]">Not Yet Reviewed</span>
            <p className="text-[11px] text-[var(--text-muted)]">A human must review and decide the next step.</p>
          </div>
          <Button size="sm" className="h-7 text-[13px]" onClick={() => setReviewOpen(true)}>Review</Button>
        </div>
      )}

      {/* Report text */}
      {report.report_text && (
        <details className="rounded-lg border border-[var(--border-subtle)] p-4">
          <summary className="text-[11px] font-medium cursor-pointer text-[var(--text-muted)]">Full Report Text</summary>
          <pre className="mt-2 text-[12px] text-[var(--text-tertiary)] whitespace-pre-wrap font-mono leading-relaxed">{report.report_text}</pre>
        </details>
      )}

      <ReviewDialog gateId={gateId} open={reviewOpen} onOpenChange={setReviewOpen} />
    </div>
  );
}
