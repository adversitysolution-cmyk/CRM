"use client"

import * as React from "react"
import { copyText } from "@/lib/copy-text"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

export function CopyButton({
  value,
  className,
  label = "Copy",
}: {
  value: string
  className?: string
  label?: string
}) {
  const [copied, setCopied] = React.useState(false)

  async function handleCopy() {
    try {
      if (await copyText(value)) {
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }
    } catch {
      // Nothing else to do.
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleCopy}
      className={cn("gap-1.5", className)}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : label}
    </Button>
  )
}
