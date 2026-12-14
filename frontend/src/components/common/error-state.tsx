import { cn } from "cn";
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
        "flex items-center gap-3 rounded-md border-l-2 border-l-danger bg-card px-3 py-3",
        className
      )}
    >
      <AlertTriangle className="size-4 shrink-0 text-danger" />
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-caption font-medium text-foreground">
          {title}
        </span>
        {message && (
          <span className="text-metadata text-muted-foreground truncate">
            {message}
          </span>
        )}
      </div>
      {onRetry && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onRetry}
          className="ml-auto shrink-0 text-metadata h-7 px-2"
        >
          Retry
        </Button>
      )}
    </div>
  );
}
