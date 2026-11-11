"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

type PrefetchOptions = NonNullable<Parameters<ReturnType<typeof useRouter>["prefetch"]>[1]>

/**
 * Quietly loads the pages a person is likely to open next, one at a time, so a
 * click finds them already in the browser. It waits until the page has settled,
 * skips data-saver connections, and repeats before the cached copies go stale.
 */
export function NavPrefetcher({ hrefs, current }: { hrefs: string[]; current: string }) {
  const router = useRouter()
  const key = hrefs.join("|")

  React.useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (connection?.saveData) return
    const targets = key.split("|").filter((href) => href && href !== current)
    const timers: number[] = []
    const run = () => {
      targets.forEach((href, index) => {
        timers.push(window.setTimeout(() => {
          if (document.visibilityState === "visible") router.prefetch(href, { kind: "full" } as PrefetchOptions)
        }, index * 350))
      })
    }
    timers.push(window.setTimeout(run, 1500))
    const repeat = window.setInterval(run, 90_000)
    return () => { timers.forEach(window.clearTimeout); window.clearInterval(repeat) }
  }, [key, current, router])

  return null
}
