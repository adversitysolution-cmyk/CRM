"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { usePendingPath } from "@/lib/navigation-store"

/**
 * Wraps the page area. Moving to another page never blanks the screen: the page
 * you are on stays until the next one is ready (the sidebar and the progress bar
 * already show where you are going). Changing a tab or filter on the same page
 * dims the content slightly so the click visibly did something.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const pending = usePendingPath()
  const samePage = !!pending && pending.split("?")[0] === pathname
  const refining = samePage && pending !== pathname + (search ? `?${search}` : "")
  return (
    <div aria-busy={refining || undefined} className={refining ? "pointer-events-none opacity-60 transition-opacity duration-150" : "transition-opacity duration-150"}>
      {children}
    </div>
  )
}
