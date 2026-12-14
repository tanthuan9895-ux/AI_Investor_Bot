"use client";

import { useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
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

// ---------- Thresholds (display only — all checks happen in backend) ----------
const THRESHOLDS = {
  profit_factor: { min: 1.2, label: "Profit Factor" },
  max_drawdown_pct: { max: 10, label: "Max Drawdown" },
  closed_trades: { min: 50, label: "Closed Trades" },
  forward_paper_days: { min: 90, label: "Forward Paper Days" },
  regimes_min: { min: 2, label: "Regimes Covered" },
};

// ---------- Overall Status Badge ----------
function OverallStatusBadge({
  status,
}: {
  status: "PASS" | "FAIL" | "INCONCLUSIVE";
}) {
  if (status === "PASS") {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-success/10 border border-success/20 px-4 py-3">
        <ShieldCheck className="size-8 text-success" />
        <div>
          <span className="text-lg font-bold text-success">PASS</span>
          <p className="text-xs text-success/80">
            All quality gate checks passed
          </p>
        </div>
      </div>
    );
  }
  if (status === "FAIL") {
    return (
      <div className="flex items-center gap-3 rounded-lg bg-danger/10 border border-danger/20 px-4 py-3">
        <ShieldX className="size-8 text-danger" />
        <div>
          <span className="text-lg font-bold text-danger">FAIL</span>
          <p className="text-xs text-danger/80">
            One or more quality gate checks failed
          </p>
        </div>
      </div>
    );
  }
  // INCONCLUSIVE — amber, distinct from both PASS and FAIL
  return (
    <div className="flex items-center gap-3 rounded-lg bg-warning/10 border border-warning/20 px-4 py-3">
      <ShieldQuestion className="size-8 text-warning" />
      <div>
        <span className="text-lg font-bold text-warning">INCONCLUSIVE</span>
        <p className="text-xs text-warning/80">
          Insufficient evidence to determine pass or fail — not a pass
        </p>
      </div>
    </div>
  );
}

// ---------- Check Status Icon ----------
function CheckIcon({ status }: { status: string }) {
  const upper = status.toUpperCase();
  if (upper === "PASS") return <CheckCircle2 className="size-4 text-success" />;
  if (upper === "FAIL") return <XCircle className="size-4 text-danger" />;
  if (upper === "SKIP") return <MinusCircle className="size-4 text-muted-foreground" />;
  return <HelpCircle className="size-4 text-warning" />;
}

// ---------- Metric Row ----------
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
    <div className="flex items-center justify-between py-1.5 border-b border-border/30 last:border-0">
      <div className="flex items-center gap-2">
        {passed ? (
          <CheckCircle2 className="size-3.5 text-success" />
        ) : (
          <XCircle className="size-3.5 text-danger" />
        )}
        <span className="text-xs">{label}</span>
      </div>
      <div className="flex items-center gap-3">
        <span
          className={`text-xs font-semibold tabular-nums ${passed ? "text-foreground" : "text-danger"}`}
        >
          {actual}
          {unit ? unit : ""}
        </span>
        <span className="text-[0.6875rem] text-muted-foreground">
          {invertComparison ? "<=" : ">="} {threshold}
          {unit ? unit : ""}
        </span>
      </div>
    </div>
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
    {
      value: "CONTINUE_PAPER",
      label: "Continue Paper",
      desc: "Keep paper trading, gather more data",
      color: "border-warning/40 bg-warning/5 hover:bg-warning/10",
      activeColor: "border-warning bg-warning/20",
    },
    {
      value: "CONSIDER_LIVE",
      label: "Consider Live",
      desc: "Flag for live trading review (manual step)",
      color: "border-success/40 bg-success/5 hover:bg-success/10",
      activeColor: "border-success bg-success/20",
    },
    {
      value: "REJECT",
      label: "Reject",
      desc: "Strategy does not meet requirements",
      color: "border-danger/40 bg-danger/5 hover:bg-danger/10",
      activeColor: "border-danger bg-danger/20",
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Review Quality Gate Report</DialogTitle>
          <DialogDescription>
            Select a decision for this quality gate evaluation. This does NOT
            automatically deploy anything.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {decisions.map((d) => (
            <button
              key={d.value}
              type="button"
              className={`w-full text-left rounded-lg border p-3 transition-colors ${
                decision === d.value ? d.activeColor : d.color
              }`}
              onClick={() => setDecision(d.value)}
            >
              <span className="text-sm font-medium">{d.label}</span>
              <p className="text-xs text-muted-foreground mt-0.5">{d.desc}</p>
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Note (optional)
          </label>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Additional context..."
          />
        </div>

        <DialogFooter>
          <Button
            onClick={handleSubmit}
            disabled={!decision || reviewMutation.isPending}
          >
            {reviewMutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Submitting...
              </>
            ) : (
              "Submit Review"
            )}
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
      <Card>
        <CardContent>
          <EmptyState
            icon={ShieldQuestion}
            title="No quality gate report selected"
            description="Run a quality gate evaluation or select a report from the history table."
          />
        </CardContent>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Quality Gate Report</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <div className="grid md:grid-cols-2 gap-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isError || !report) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Quality Gate Report</CardTitle>
        </CardHeader>
        <CardContent>
          <ErrorState
            title="Failed to load report"
            onRetry={() => refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  const tm = report.trading_metrics;
  const regimesCount = tm.regimes_covered
    ? tm.regimes_covered.split(",").filter(Boolean).length
    : 0;

  const isReviewed = report.review?.decision !== null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardCheck className="size-4" />
          Quality Gate Report #{report.id}
        </CardTitle>
        <CardDescription>
          Strategy v{report.strategy_version} — evaluated{" "}
          {formatRelativeTime(report.created_at)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Overall Status */}
        <OverallStatusBadge status={report.overall_status} />

        {/* Warning: PASS does not guarantee live */}
        <div className="flex items-start gap-2 rounded-md border border-warning/20 bg-warning/5 px-3 py-2">
          <AlertTriangle className="size-4 text-warning shrink-0 mt-0.5" />
          <p className="text-xs text-warning/90">
            PASS does not guarantee future profitability. No automatic
            transition to LIVE trading. All decisions require manual human
            review.
          </p>
        </div>

        {/* Two tracks side by side */}
        <div className="grid md:grid-cols-2 gap-4">
          {/* Track 1: System Validation */}
          <div className="rounded-lg border border-border/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <ShieldCheck className="size-4" />
                System Validation
              </h4>
              <span
                className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                  report.system_status.toUpperCase() === "PASS"
                    ? "bg-success/10 text-success"
                    : report.system_status.toUpperCase() === "FAIL"
                      ? "bg-danger/10 text-danger"
                      : "bg-warning/10 text-warning"
                }`}
              >
                {report.system_status}
              </span>
            </div>

            {/* Progress bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Checks passed</span>
                <span>
                  {report.system_checks.filter((c) => c.status.toUpperCase() === "PASS").length}
                  {" / "}
                  {report.system_checks.length}
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-success transition-all"
                  style={{
                    width: `${
                      report.system_checks.length > 0
                        ? (report.system_checks.filter(
                            (c) => c.status.toUpperCase() === "PASS",
                          ).length /
                            report.system_checks.length) *
                          100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {/* Individual checks */}
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {report.system_checks.map((check, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between py-1 border-b border-border/20 last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <CheckIcon status={check.status} />
                    <div>
                      <span className="text-xs font-medium">
                        {check.check_name}
                      </span>
                      {check.category && (
                        <span className="text-[0.625rem] text-muted-foreground ml-1.5">
                          [{check.category}]
                        </span>
                      )}
                    </div>
                  </div>
                  {check.details && (
                    <span className="text-[0.625rem] text-muted-foreground max-w-[120px] truncate">
                      {check.details}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Track 2: Trading Performance */}
          <div className="rounded-lg border border-border/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <BarChart3 className="size-4" />
                Trading Performance
              </h4>
              <span
                className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                  report.trading_status.toUpperCase() === "PASS"
                    ? "bg-success/10 text-success"
                    : report.trading_status.toUpperCase() === "FAIL"
                      ? "bg-danger/10 text-danger"
                      : "bg-warning/10 text-warning"
                }`}
              >
                {report.trading_status}
              </span>
            </div>

            <div className="space-y-0">
              <MetricRow
                label={THRESHOLDS.closed_trades.label}
                actual={formatNumber(tm.closed_trades)}
                threshold={String(THRESHOLDS.closed_trades.min)}
                passed={tm.closed_trades >= THRESHOLDS.closed_trades.min}
              />
              <MetricRow
                label={THRESHOLDS.profit_factor.label}
                actual={
                  tm.profit_factor !== null
                    ? tm.profit_factor.toFixed(2)
                    : "--"
                }
                threshold={String(THRESHOLDS.profit_factor.min)}
                passed={
                  tm.profit_factor !== null &&
                  tm.profit_factor >= THRESHOLDS.profit_factor.min
                }
              />
              <MetricRow
                label={THRESHOLDS.max_drawdown_pct.label}
                actual={
                  tm.max_drawdown_pct !== null
                    ? Math.abs(tm.max_drawdown_pct).toFixed(2)
                    : "--"
                }
                threshold={String(THRESHOLDS.max_drawdown_pct.max)}
                passed={
                  tm.max_drawdown_pct !== null &&
                  Math.abs(tm.max_drawdown_pct) <=
                    THRESHOLDS.max_drawdown_pct.max
                }
                unit="%"
                invertComparison
              />
              <MetricRow
                label="Expectancy"
                actual={formatRR(tm.expectancy_r)}
                threshold="0.0R"
                passed={tm.expectancy_r !== null && tm.expectancy_r > 0}
              />
              <MetricRow
                label={THRESHOLDS.forward_paper_days.label}
                actual={String(tm.forward_paper_days)}
                threshold={String(THRESHOLDS.forward_paper_days.min)}
                passed={
                  tm.forward_paper_days >= THRESHOLDS.forward_paper_days.min
                }
              />
              <MetricRow
                label={THRESHOLDS.regimes_min.label}
                actual={String(regimesCount)}
                threshold={String(THRESHOLDS.regimes_min.min)}
                passed={regimesCount >= THRESHOLDS.regimes_min.min}
              />
              <div className="flex items-center justify-between py-1.5">
                <div className="flex items-center gap-2">
                  {tm.sample_sufficient ? (
                    <CheckCircle2 className="size-3.5 text-success" />
                  ) : (
                    <XCircle className="size-3.5 text-danger" />
                  )}
                  <span className="text-xs">Sample Sufficient</span>
                </div>
                <span
                  className={`text-xs font-semibold ${tm.sample_sufficient ? "text-success" : "text-danger"}`}
                >
                  {tm.sample_sufficient ? "Yes" : "No"}
                </span>
              </div>
            </div>

            {/* Additional metrics */}
            <div className="border-t border-border/30 pt-2 space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Win Rate</span>
                <span className="font-medium tabular-nums">
                  {tm.win_rate !== null ? formatPercent(tm.win_rate) : "--"}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Net PnL</span>
                <span className="font-medium tabular-nums">
                  {formatPnl(tm.net_pnl)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Review Section */}
        {isReviewed ? (
          <div className="rounded-lg border border-border/50 p-4 space-y-2">
            <h4 className="text-sm font-semibold flex items-center gap-1.5">
              <MessageSquare className="size-4" />
              Review Decision
            </h4>
            <div className="flex items-center gap-3">
              <span
                className={`text-sm font-bold px-3 py-1 rounded-full ${
                  report.review.decision === "CONSIDER_LIVE"
                    ? "bg-success/10 text-success"
                    : report.review.decision === "CONTINUE_PAPER"
                      ? "bg-warning/10 text-warning"
                      : "bg-danger/10 text-danger"
                }`}
              >
                {report.review.decision}
              </span>
              {report.review.reviewed_by && (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <User className="size-3" />
                  {report.review.reviewed_by}
                </span>
              )}
              {report.review.reviewed_at && (
                <span className="text-xs text-muted-foreground">
                  {formatRelativeTime(report.review.reviewed_at)}
                </span>
              )}
            </div>
            {report.review.note && (
              <p className="text-xs text-muted-foreground italic border-l-2 border-border pl-2">
                {report.review.note}
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-border/50 p-4">
            <div>
              <h4 className="text-sm font-semibold">Not Yet Reviewed</h4>
              <p className="text-xs text-muted-foreground">
                A human must review and decide the next step.
              </p>
            </div>
            <Button size="sm" onClick={() => setReviewOpen(true)}>
              Review
            </Button>
          </div>
        )}

        {/* Report text if present */}
        {report.report_text && (
          <details className="rounded-lg border border-border/50 p-4">
            <summary className="text-xs font-medium cursor-pointer text-muted-foreground">
              Full Report Text
            </summary>
            <pre className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap font-mono leading-relaxed">
              {report.report_text}
            </pre>
          </details>
        )}
      </CardContent>

      <ReviewDialog
        gateId={gateId}
        open={reviewOpen}
        onOpenChange={setReviewOpen}
      />
    </Card>
  );
}
