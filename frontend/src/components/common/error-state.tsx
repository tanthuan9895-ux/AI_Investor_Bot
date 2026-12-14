import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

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
        "bg-negative-muted/30 border border-negative/20 rounded-lg p-4",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="size-5 shrink-0 text-negative mt-0.5" />
        <div className="flex flex-col min-w-0">
          <span className="text-[14px] font-medium text-tp">
            {title}
          </span>
          {message && (
            <span className="text-[13px] text-ts mt-1 truncate">
              {message}
            </span>
          )}
          {onRetry && (
            <div className="mt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
              >
                Retry
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
