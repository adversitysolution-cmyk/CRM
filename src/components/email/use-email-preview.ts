"use client"

import * as React from "react"
import { previewEmailDesign } from "@/actions/email-preview"
import type { EmailDesign } from "@/lib/campaign-design"
import { designHtml } from "@/lib/journeys/email-links"

export type EmailPreviewState = { html: string; warnings: string[]; loading: boolean; message: string | null; /** The page is older than the running app, so reloading is the fix. */ stale: boolean }

/**
 * What the email will look like. Blocks and the simple editor render instantly
 * in the browser. Pasted HTML goes through the real server pipeline (CSS inlined,
 * unsafe markup removed) so the preview matches what recipients actually get.
 */
export function useEmailPreview(design: EmailDesign): EmailPreviewState {
  const [server, setServer] = React.useState<{ html: string; warnings: string[]; message: string | null; stale: boolean }>({ html: "", warnings: [], message: null, stale: false })
  const [loading, setLoading] = React.useState(false)
  const key = design.mode === "HTML" ? design.customHtml : ""
  React.useEffect(() => {
    if (design.mode !== "HTML") return
    if (!design.customHtml.trim()) { setServer({ html: "", warnings: [], message: null, stale: false }); setLoading(false); return }
    let active = true
    setLoading(true)
    const handle = window.setTimeout(async () => {
      try {
        const result = await previewEmailDesign(design)
        if (!active) return
        if (result.ok) setServer({ html: result.html, warnings: result.warnings, message: null, stale: false })
        else setServer((current) => ({ ...current, message: result.message, stale: false }))
      } catch {
        // Usually the app was updated while this page stayed open, so its buttons point at an old version.
        if (active) setServer((current) => ({ ...current, message: "The preview could not load. The app may have just been updated, so reload this page and try again.", stale: true }))
      } finally {
        if (active) setLoading(false)
      }
    }, 700)
    return () => { active = false; window.clearTimeout(handle) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design.mode, key])
  if (design.mode === "HTML") return { ...server, loading }
  return { html: designHtml(design), warnings: [], loading: false, message: null, stale: false }
}
