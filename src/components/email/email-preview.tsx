"use client"

import * as React from "react"
import { AlertCircle, Info, Loader2, Monitor, Smartphone } from "lucide-react"
import { previewDocument, type EmailDesign } from "@/lib/campaign-design"
import { useEmailPreview } from "@/components/email/use-email-preview"

/** Live, sandboxed preview of an email design with a desktop / phone switch. */
export function EmailPreview({ design, from, subject, heightClass = "h-[560px]" }: { design: EmailDesign; from?: string; subject?: string; heightClass?: string }) {
  const [view, setView] = React.useState<"desktop" | "phone">("desktop")
  const preview = useEmailPreview(design)
  const empty = !preview.html.trim()
  // The panel is narrow, so "Desktop" is drawn at a real desktop width and shrunk to fit, and "Phone" at a true 375px.
  const frameBox = React.useRef<HTMLDivElement>(null)
  const [boxWidth, setBoxWidth] = React.useState(0)
  React.useEffect(() => {
    const element = frameBox.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width))
    observer.observe(element)
    setBoxWidth(element.getBoundingClientRect().width)
    return () => observer.disconnect()
  }, [empty, view])
  const virtualWidth = view === "phone" ? 375 : 680
  const scale = boxWidth ? Math.min(1, boxWidth / virtualWidth) : 1
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_1px_2px_rgba(18,18,200,0.05)]">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-foreground">Preview{preview.loading && <Loader2 className="size-3.5 animate-spin text-brand" aria-label="Updating preview" />}</div>
        <div role="group" aria-label="Preview size" className="flex gap-1 rounded-lg bg-brand-50 p-1">
          {([["desktop", Monitor, "Desktop"], ["phone", Smartphone, "Phone"]] as const).map(([id, Icon, label]) => <button key={id} type="button" aria-label={`${label} preview`} aria-pressed={view === id} onClick={() => setView(id)} className={`rounded-md p-1.5 transition-colors ${view === id ? "bg-white text-brand shadow-sm" : "text-muted-foreground hover:text-foreground"}`}><Icon className="size-3.5" /></button>)}
        </div>
      </div>
      {(from || subject !== undefined) && <div className="space-y-0.5 border-b border-border bg-brand-50/60 px-4 py-2 text-[11px] text-muted-foreground"><p className="truncate"><span className="font-semibold text-foreground">From:</span> {from || "Your sender"}</p><p className="truncate"><span className="font-semibold text-foreground">Subject:</span> {subject || "Your subject"}</p></div>}
      <div className="bg-brand-50/50 p-3">
        <div className={`mx-auto overflow-hidden rounded-xl border border-border bg-white shadow-sm transition-[max-width] duration-200 ${view === "phone" ? "max-w-[375px]" : "max-w-full"}`}>
          {empty ? <div className={`flex ${heightClass} items-center justify-center px-6 text-center text-sm text-muted-foreground`}>{preview.loading ? "Preparing your preview…" : "Your email will appear here as you build it."}</div>
            : <div ref={frameBox} className={`relative ${heightClass}`}><iframe title={`Email preview, ${view}`} sandbox="" srcDoc={previewDocument(preview.html, design.mode)} className="absolute left-0 top-0 border-0 bg-white" style={{ width: virtualWidth, height: `calc(100% / ${scale})`, transform: `scale(${scale})`, transformOrigin: "top left" }} /></div>}
        </div>
      </div>
      {preview.message && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-amber-50 px-4 py-2.5 text-xs text-amber-900"><span className="flex min-w-0 flex-1 items-start gap-2"><AlertCircle className="mt-0.5 size-3.5 shrink-0" />{preview.message}</span>{preview.stale && <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800">Reload page</button>}</div>}
      {preview.warnings.length > 0 && <ul className="space-y-1 border-t border-border bg-brand-50/60 px-4 py-2.5">{preview.warnings.map((note) => <li key={note} className="flex items-start gap-2 text-[11px] leading-snug text-muted-foreground"><Info className="mt-0.5 size-3 shrink-0 text-brand" />{note}</li>)}</ul>}
      <p className="border-t border-border px-4 py-2.5 text-[11px] leading-snug text-muted-foreground">{view === "desktop" ? "Desktop view, drawn at full width and shrunk to fit this panel. " : "Phone view at 375 pixels wide. "}This is what recipients get. A tracked unsubscribe link is added at the bottom when it is sent.</p>
    </div>
  )
}
