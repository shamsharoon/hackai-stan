"use client"

import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

type CopyState = "idle" | "copied" | "failed"

const LABELS: Record<CopyState, string> = {
  idle: "Copy",
  copied: "Copied",
  failed: "Copy failed",
}

const RESET_AFTER_MS = 1600

type CopyButtonProps = Omit<React.ComponentProps<typeof Button>, "onClick" | "children"> & {
  value: string
}

function CopyButton({ value, className, variant = "ghost", size = "sm", ...props }: CopyButtonProps) {
  const [state, setState] = React.useState<CopyState>("idle")

  React.useEffect(() => {
    if (state === "idle") {
      return
    }
    const timer = window.setTimeout(() => setState("idle"), RESET_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setState("copied")
    } catch {
      setState("failed")
    }
  }

  const Icon = state === "copied" ? CheckIcon : CopyIcon

  return (
    <Button
      data-slot="copy-button"
      data-state={state}
      variant={variant}
      size={size}
      onClick={copy}
      className={cn("tabular-nums", className)}
      {...props}
    >
      <Icon
        key={state}
        data-icon="inline-start"
        className="size-3.5 data-[state=copied]:animate-in data-[state=copied]:zoom-in-50 data-[state=copied]:duration-200 data-[state=copied]:ease-soft"
        data-state={state}
      />
      <span key={`label-${state}`} aria-live="polite" className="animate-in fade-in-0 slide-in-from-bottom-1 duration-200 ease-soft">
        {LABELS[state]}
      </span>
    </Button>
  )
}

export { CopyButton }
