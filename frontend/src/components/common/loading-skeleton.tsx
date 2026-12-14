import { cn } from "@/lib/utils";

interface ShimmerBlockProps {
  className?: string;
  style?: React.CSSProperties;
}

function ShimmerBlock({ className, style }: ShimmerBlockProps) {
  return (
    <div
      className={cn(
        "rounded-md",
        "bg-[length:200%_100%] animate-shimmer",
        "bg-gradient-to-r from-[var(--glass-bg)] via-[var(--glass-highlight)] to-[var(--glass-bg)]",
        className,
      )}
      style={style}
    />
  );
}

interface SkeletonCardProps {
  className?: string;
}

export function SkeletonCard({ className }: SkeletonCardProps) {
  return (
    <div
      className={cn(
        "glass-panel p-5",
        className,
      )}
    >
      <ShimmerBlock className="h-3 w-24" />
      <div className="mt-3 space-y-2.5">
        <ShimmerBlock className="h-7 w-24" />
        <ShimmerBlock className="h-3 w-full" />
        <ShimmerBlock className="h-3 w-3/4" />
      </div>
    </div>
  );
}

interface SkeletonTableProps {
  rows?: number;
  cols?: number;
  className?: string;
}

export function SkeletonTable({
  rows = 5,
  cols = 4,
  className,
}: SkeletonTableProps) {
  return (
    <div className={cn("w-full space-y-1.5", className)}>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={`row-${r}`}
          className="flex items-center gap-3 h-10 px-3 rounded-md"
          style={{
            background: r % 2 === 0 ? "var(--glass-highlight)" : "transparent",
          }}
        >
          {Array.from({ length: cols }).map((_, c) => (
            <ShimmerBlock
              key={`cell-${r}-${c}`}
              className={cn("h-3.5 flex-1", c === 0 && "max-w-[120px]")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

interface SkeletonChartProps {
  className?: string;
}

export function SkeletonChart({ className }: SkeletonChartProps) {
  return (
    <div
      className={cn(
        "glass-panel p-5",
        className,
      )}
    >
      <ShimmerBlock className="h-3 w-20" />
      <div className="flex items-end gap-1.5 h-48 mt-4">
        {Array.from({ length: 12 }).map((_, i) => {
          const heights = [40, 65, 55, 80, 45, 70, 60, 90, 50, 75, 35, 85];
          return (
            <ShimmerBlock
              key={`bar-${i}`}
              className="flex-1 rounded-sm"
              style={{ height: `${heights[i]}%` }}
            />
          );
        })}
      </div>
    </div>
  );
}

interface SkeletonPageProps {
  className?: string;
}

export function SkeletonPage({ className }: SkeletonPageProps) {
  return (
    <div className={cn("space-y-5", className)}>
      {/* Header skeleton */}
      <div className="flex items-center justify-between">
        <ShimmerBlock className="h-6 w-48" />
        <ShimmerBlock className="h-8 w-24 rounded-lg" />
      </div>

      {/* Stat cards row */}
      <div className="grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={`card-${i}`} />
        ))}
      </div>

      {/* Chart skeleton */}
      <SkeletonChart />
    </div>
  );
}
