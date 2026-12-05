import * as React from "react"
import { cn } from "cn"

type PageShellProps = React.ComponentProps<"div"> & {
  wordmark: React.ReactNode
  nav?: React.ReactNode
  footer?: React.ReactNode
}

function PageShell({
  wordmark,
  nav,
  footer,
  className,
  children,
  ...props
}: PageShellProps) {
  return (
    <div
      data-slot="page-shell"
      className={cn(
        "mx-auto flex min-h-svh w-full max-w-[640px] flex-col px-4 sm:px-6",
        className
      )}
      {...props}
    >
      <header className="flex items-baseline justify-between gap-4 border-b border-border py-8">
        <div className="font-serif text-2xl leading-none">{wordmark}</div>
        {nav ? (
          <nav className="flex items-baseline gap-5 text-[13px] text-muted-foreground [&_a]:transition-colors [&_a]:duration-150 [&_a]:ease-[ease] [&_a:hover]:text-foreground [&_a[aria-current=page]]:text-foreground">
            {nav}
          </nav>
        ) : null}
      </header>
      <main className="flex flex-1 flex-col gap-12 py-10">{children}</main>
      {footer ? (
        <footer className="border-t border-border py-6 text-[12px] text-muted-foreground">
          {footer}
        </footer>
      ) : null}
    </div>
  )
}

export { PageShell }
