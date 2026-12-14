import { cn } from "cn";
import { TestTube2 } from "lucide-react";

interface PaperModeBadgeProps {
  className?: string;
}

export function PaperModeBadge({ className }: PaperModeBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning",
        className
      )}
    >
      <TestTube2 className="size-3.5" />
      PAPER MODE
    </span>
  );
}
