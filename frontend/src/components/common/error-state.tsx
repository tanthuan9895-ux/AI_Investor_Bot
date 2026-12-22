import { cn } from "@/lib/utils";
import { CircleAlert, RefreshCw } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ title = "Không tải được dữ liệu", message, onRetry, className }: ErrorStateProps) {
  return (
    <div role="alert"
      className={cn("flex items-start gap-3 rounded-[14px] border border-[rgba(248,113,113,0.25)] bg-[rgba(248,113,113,0.06)] p-4", className)}>
      <CircleAlert size={18} strokeWidth={1.75} aria-hidden className="mt-0.5 flex-none text-loss" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-fg">{title}</p>
        {message && <p className="mt-0.5 break-words text-[13px] leading-5 text-fg-2">{message}</p>}
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry}
          className="inline-flex h-[30px] flex-none items-center gap-1.5 rounded-[6px] border border-line bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-hover">
          <RefreshCw size={14} aria-hidden /> Thử lại
        </button>
      )}
    </div>
  );
}
