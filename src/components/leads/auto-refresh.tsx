"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export function AutoRefresh({ intervalMs = 30_000 }: { intervalMs?: number }) {
  const router = useRouter()

  useEffect(() => {
    // Focus, visibility and the timer can all fire together; refresh at most every 5s.
    let last = Date.now()
    const refreshIfVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 5_000) return
      last = Date.now()
      router.refresh()
    }

    const id = window.setInterval(refreshIfVisible, intervalMs)
    window.addEventListener("focus", refreshIfVisible)
    document.addEventListener("visibilitychange", refreshIfVisible)

    return () => {
      window.clearInterval(id)
      window.removeEventListener("focus", refreshIfVisible)
      document.removeEventListener("visibilitychange", refreshIfVisible)
    }
  }, [router, intervalMs])

  return null
}
