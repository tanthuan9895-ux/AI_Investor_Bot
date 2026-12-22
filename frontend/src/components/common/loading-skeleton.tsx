import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

/** Loading placeholders: one shimmer style everywhere (ui/skeleton). */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-[14px] border border-line bg-surface p-5", className)} aria-busy="true" aria-label="Đang tải">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-3 w-40" />
    </div>
  );
}

export function SkeletonTable({ rows = 5, cols = 4, className }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={cn("rounded-[14px] border border-line bg-surface p-4", className)} aria-busy="true" aria-label="Đang tải">
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className="h-4" />)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SkeletonChart({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-5", className)} aria-busy="true" aria-label="Đang tải">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-[220px] w-full" />
    </div>
  );
}

export function SkeletonPage({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-6", className)} aria-busy="true" aria-label="Đang tải">
      <Skeleton className="h-7 w-48" />
      <div className="grid gap-4 sm:grid-cols-3">
        <SkeletonCard /><SkeletonCard /><SkeletonCard />
      </div>
      <SkeletonChart />
    </div>
  );
}
