import * as React from "react"
import { cn } from "cn"

function FancyLink({ className, ...props }: React.ComponentProps<"a">) {
  return (
    <a
      data-slot="fancy-link"
      className={cn(
        "relative inline-block cursor-pointer text-foreground outline-none",
        "after:absolute after:inset-x-0 after:-bottom-px after:h-px after:origin-right after:scale-x-0 after:bg-current",
        "after:transition-transform after:duration-[325ms] after:ease-sweep",
        "hover:after:origin-left hover:after:scale-x-100",
        "focus-visible:rounded-[2px] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className
      )}
      {...props}
    />
  )
}

export { FancyLink }
