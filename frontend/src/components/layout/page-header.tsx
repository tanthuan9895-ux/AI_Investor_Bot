import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
}

/** One page-title style for every page (v2: large light title, muted subtitle, actions right). */
export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div className={cn("fx-title-row", className)}>
      <div className="min-w-0">
        <h1 className="fx-title">{title}</h1>
        {subtitle && <p className="fx-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
