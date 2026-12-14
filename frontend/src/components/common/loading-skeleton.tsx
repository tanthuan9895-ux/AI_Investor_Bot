import { cn } from "cn";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface ShimmerBlockProps {
  className?: string;
  style?: React.CSSProperties;
}

function ShimmerBlock({ className, style }: ShimmerBlockProps) {
  return (
    <div
      className={cn(
        "rounded-sm bg-surface-elevated animate-shimmer",
        "bg-[length:200%_100%]",
        "bg-gradient-to-r from-surface-elevated via-[#1a2340] to-surface-elevated",
        className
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
    <Card className={className} size="sm">
      <CardHeader className="pb-1">
        <ShimmerBlock className="h-3 w-24" />
      </CardHeader>
      <CardContent className="space-y-2">
        <ShimmerBlock className="h-6 w-20" />
        <ShimmerBlock className="h-3 w-full" />
        <ShimmerBlock className="h-3 w-3/4" />
      </CardContent>
    </Card>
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
    <div className={cn("w-full space-y-1", className)}>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={`row-${r}`}
          className="flex items-center gap-3"
          style={{ height: 32 }}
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
    <Card className={className} size="sm">
      <CardHeader className="pb-1">
        <ShimmerBlock className="h-3 w-16" />
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-1.5 h-48">
          {Array.from({ length: 16 }).map((_, i) => (
            <ShimmerBlock
              key={`bar-${i}`}
              className="flex-1 rounded-sm"
              style={{ height: `${25 + Math.random() * 65}%` }}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
