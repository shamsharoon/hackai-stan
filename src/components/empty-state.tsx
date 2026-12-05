import * as React from "react"
import { cn } from "cn"

type EmptyStateProps = Omit<React.ComponentProps<"div">, "title"> & {
  icon?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
}

function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex w-full animate-in flex-col items-center gap-1.5 px-4 py-12 text-center duration-200 ease-soft fade-in-0 slide-in-from-bottom-1",
        className
      )}
      {...props}
    >
      {icon ? (
        <div aria-hidden className="mb-1.5 text-foreground/40 [&_svg]:size-5">
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-medium">{title}</p>
      {description ? (
        <p className="max-w-[32ch] text-[13px] text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  )
}

export { EmptyState }
