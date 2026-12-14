import { cn } from "@/lib/utils";
import { Inbox, type LucideIcon } from "lucide-react";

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
        "glass-panel flex flex-col items-center justify-center py-16 px-6 text-center",
        className,
      )}
    >
      <div className="flex size-14 items-center justify-center rounded-xl bg-[var(--accent-violet-muted)]">
        <Icon className="size-7 gradient-text-ai" />
      </div>
      <span className="text-[15px] font-medium text-[var(--text-primary)] mt-5">
        {title}
      </span>
      {description && (
        <span className="text-[13px] text-[var(--text-tertiary)] mt-2 max-w-sm mx-auto leading-relaxed">
          {description}
        </span>
      )}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-all hover:border-[var(--glass-border-hover)] hover:bg-[var(--glass-bg-strong)]"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
