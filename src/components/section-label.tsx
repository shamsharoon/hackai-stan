import * as React from "react"
import { cn } from "cn"

type SectionLabelProps = React.ComponentProps<"h2"> & {
  as?: "h2" | "h3" | "div"
}

function SectionLabel({ as: Tag = "h2", className, children, ...props }: SectionLabelProps) {
  return (
    <Tag
      data-slot="section-label"
      className={cn(
        "flex items-center gap-3 font-mono text-[11px] font-normal tracking-[0.18em] text-foreground/40 uppercase tabular-nums",
        className
      )}
      {...props}
    >
      <span className="shrink-0">{children}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
    </Tag>
  )
}

export { SectionLabel }
