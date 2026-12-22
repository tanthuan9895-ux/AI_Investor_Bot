import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-shimmer rounded-[6px] bg-[linear-gradient(90deg,var(--ds-surface-2)_0%,var(--ds-surface-hover)_50%,var(--ds-surface-2)_100%)] bg-[length:200%_100%]", className)}
      {...props}
    />
  )
}

export { Skeleton }
