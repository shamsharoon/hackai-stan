import * as React from "react"
import { cn } from "cn"

type SettingsRowProps = Omit<React.ComponentProps<"div">, "children"> & {
  label: React.ReactNode
  description?: React.ReactNode
  htmlFor?: string
  children: React.ReactNode
}

function SettingsRow({ label, description, htmlFor, children, className, ...props }: SettingsRowProps) {
  return (
    <div
      data-slot="settings-row"
      className={cn(
        "flex min-h-11 items-center justify-between gap-4 border-b border-border py-2 last:border-b-0",
        className
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {description ? <p className="text-[13px] text-muted-foreground">{description}</p> : null}
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  )
}

export { SettingsRow }
