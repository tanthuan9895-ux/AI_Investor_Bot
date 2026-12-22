import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-[36px] w-full min-w-0 rounded-[10px] border border-line-strong bg-bg-2 px-3 text-[13px] text-fg outline-none transition-colors duration-150 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-[13px] file:font-medium file:text-fg placeholder:text-fg-3 hover:border-[rgba(161,167,179,0.3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 aria-[invalid=true]:border-[rgba(248,113,113,0.6)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
