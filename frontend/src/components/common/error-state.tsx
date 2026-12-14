import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "glass-panel border-[var(--loss)] border-opacity-30 p-5",
        className,
      )}
      style={{ borderColor: "rgba(255, 100, 124, 0.25)" }}
    >
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--loss-muted)]">
          <AlertTriangle className="size-5 text-[var(--loss)]" />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-[14px] font-medium text-[var(--text-primary)]">
            {title}
          </span>
          {message && (
            <span className="text-[13px] text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              {message}
            </span>
          )}
          {onRetry && (
            <div className="mt-4">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-all hover:border-[var(--glass-border-hover)] hover:bg-[var(--glass-bg-strong)]"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
