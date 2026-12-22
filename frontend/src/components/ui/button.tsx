import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-transparent text-[13px] font-medium outline-none transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-']):not([class*='h-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-brand text-bg hover:bg-brand-hover",
        outline:
          "border-line-strong bg-transparent text-fg hover:bg-surface-2 aria-expanded:bg-surface-2",
        secondary:
          "border-line bg-surface-2 text-fg hover:bg-surface-hover aria-expanded:bg-surface-hover",
        ghost:
          "text-fg-2 hover:bg-surface-2 hover:text-fg aria-expanded:bg-surface-2 aria-expanded:text-fg",
        destructive:
          "border-[rgba(248,113,113,0.35)] bg-transparent text-loss hover:bg-loss-soft",
        link: "text-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[36px] px-[14px]",
        xs: "h-[24px] gap-1 rounded-[6px] px-2 text-[12px] [&_svg:not([class*='size-']):not([class*='h-'])]:size-3",
        sm: "h-[30px] gap-1.5 rounded-[6px] px-[10px] text-[12px] [&_svg:not([class*='size-']):not([class*='h-'])]:size-3.5",
        lg: "h-[40px] px-4",
        icon: "size-[36px]",
        "icon-xs":
          "size-[24px] rounded-[6px] [&_svg:not([class*='size-']):not([class*='h-'])]:size-3",
        "icon-sm": "size-[30px] rounded-[6px]",
        "icon-lg": "size-[40px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
