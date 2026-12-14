import { cn } from "cn";
import { Inbox, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 py-6 px-2",
        className
      )}
    >
      <Icon className="size-[32px] shrink-0 text-[var(--text-muted)]" />
      <div className="flex flex-col gap-0.5">
        <span className="text-caption text-muted-foreground">{title}</span>
        {description && (
          <span className="text-metadata text-[var(--text-muted)]">
            {description}
          </span>
        )}
      </div>
      {action && (
        <Button
          variant="ghost"
          size="sm"
          onClick={action.onClick}
          className="ml-auto shrink-0 text-metadata h-7 px-2"
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
