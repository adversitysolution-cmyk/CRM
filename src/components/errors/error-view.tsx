"use client"

import * as React from "react"
import Link from "next/link"
import { RefreshCw, WifiOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandMark } from "@/components/brand/brand-mark"

/**
 * What people see when a page fails to load. It deliberately shows nothing from
 * the underlying error (no database, server or stack details): only a calm message
 * and a short reference code that support can look up in the server logs.
 */
export function ErrorView({ digest, reset, home = "/", homeLabel = "Go to home", fullPage = false }: {
  digest?: string
  reset?: () => void
  home?: string
  homeLabel?: string
  fullPage?: boolean
}) {
  const [offline, setOffline] = React.useState(false)
  React.useEffect(() => {
    const update = () => setOffline(typeof navigator !== "undefined" && navigator.onLine === false)
    update()
    window.addEventListener("online", update)
    window.addEventListener("offline", update)
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update) }
  }, [])
  return (
    <div role="alert" className={`flex flex-col items-center justify-center gap-4 px-4 text-center ${fullPage ? "min-h-svh bg-white" : "min-h-[55vh]"}`}>
      {fullPage && <BrandMark size="lg" />}
      <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
        {offline ? <WifiOff className="size-6" /> : <RefreshCw className="size-6" />}
      </span>
      <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{offline ? "You’re offline" : "We couldn’t load this page"}</h1>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
        {offline
          ? "Check your internet connection. This page will work again as soon as you’re back online."
          : "This is usually temporary. Please try again in a moment. If it keeps happening, contact support and share the reference below."}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {reset && <Button onClick={reset} className="h-10 rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-700">Try again</Button>}
        <Button asChild variant="outline" className="h-10 rounded-xl border-brand px-5 text-sm font-semibold text-brand hover:bg-brand-50"><Link href={home}>{homeLabel}</Link></Button>
      </div>
      {digest && <p className="text-[11px] text-muted-foreground">Reference: <code className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-brand-700">{digest}</code></p>}
    </div>
  )
}
