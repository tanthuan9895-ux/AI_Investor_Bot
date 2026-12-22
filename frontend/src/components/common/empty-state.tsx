import { cn } from "@/lib/utils";
import { Inbox, type LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

/** Quiet empty state: says what is missing and when it will appear. Never shows fake data. */
export function EmptyState({ icon: Icon = Inbox, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 rounded-[14px] border border-line bg-surface px-6 py-12 text-center", className)}>
      <Icon size={20} strokeWidth={1.5} aria-hidden className="text-fg-3" />
      <p className="text-[14px] font-medium text-fg">{title}</p>
      {description && <p className="max-w-[420px] text-[13px] leading-5 text-fg-2">{description}</p>}
      {action && (
        <button type="button" onClick={action.onClick}
          className="mt-3 inline-flex h-[32px] items-center rounded-[8px] border border-line bg-surface-2 px-3 text-[13px] font-medium text-fg transition-colors hover:bg-surface-hover">
          {action.label}
        </button>
      )}
    </div>
  );
}
