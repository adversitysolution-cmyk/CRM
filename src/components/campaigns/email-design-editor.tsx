"use client"

import * as React from "react"
import { Code2, Heading1, LayoutTemplate, Link2, Type } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { BlockBuilder } from "@/components/email/block-builder"
import { HtmlCodeEditor } from "@/components/email/html-code-editor"
import { type EditorMode, type EmailDesign } from "@/lib/campaign-design"

const MODES: { id: EditorMode; name: string; note: string; icon: typeof LayoutTemplate }[] = [
  { id: "DRAG_DROP", name: "Drag and drop", note: "Build with blocks", icon: LayoutTemplate },
  { id: "SIMPLE", name: "Simple editor", note: "Write a personal email", icon: Type },
  { id: "HTML", name: "HTML code", note: "Paste your own design", icon: Code2 },
]

/** The three ways to write an email. Shared by campaigns and journeys. */
export function EmailDesignEditor({ design, onChange }: { design: EmailDesign; onChange: (design: EmailDesign) => void }) {
  const simpleRef = React.useRef<HTMLTextAreaElement>(null)
  const update = (patch: Partial<EmailDesign>) => onChange({ ...design, ...patch })

  function insertSyntax(before: string, after = "") {
    const element = simpleRef.current
    if (!element) return
    const start = element.selectionStart, end = element.selectionEnd
    const selected = design.simpleText.slice(start, end)
    update({ simpleText: design.simpleText.slice(0, start) + before + selected + after + design.simpleText.slice(end) })
    requestAnimationFrame(() => { element.focus(); element.setSelectionRange(start + before.length, start + before.length + selected.length) })
  }

  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Editor type" className="grid gap-2 sm:grid-cols-3">
        {MODES.map(({ id, name, note, icon: Icon }) => (
          <button key={id} type="button" role="radio" aria-checked={design.mode === id} onClick={() => update({ mode: id })}
            className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand ${design.mode === id ? "border-brand bg-brand-50 shadow-[0_6px_16px_-10px_rgba(18,18,200,0.5)]" : "border-border bg-white hover:border-brand-200"}`}>
            <Icon className={`mb-2 size-4 ${design.mode === id ? "text-brand" : "text-muted-foreground"}`} />
            <span className="block text-xs font-semibold text-foreground">{name}</span>
            <span className="mt-1 block text-[11px] text-muted-foreground">{note}</span>
          </button>
        ))}
      </div>

      {design.mode === "DRAG_DROP" && <BlockBuilder blocks={design.blocks} onChange={(blocks) => update({ blocks })} />}

      {design.mode === "SIMPLE" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-brand-50 p-2">
            <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => insertSyntax("# ")}><Heading1 className="mr-1 size-4" />Heading</Button>
            <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => insertSyntax("**", "**")}><strong>B</strong></Button>
            <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => insertSyntax("_", "_")}><em>I</em></Button>
            <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={() => insertSyntax("[", "](https://example.com)")}><Link2 className="mr-1 size-4" />Link</Button>
          </div>
          <Label htmlFor="simple-body">Message</Label>
          <Textarea ref={simpleRef} id="simple-body" value={design.simpleText} onChange={(e) => update({ simpleText: e.target.value })} placeholder={"Hi there,\n\nWe have something special for you…"} className="min-h-80 rounded-xl border-border bg-white text-sm leading-relaxed" />
          <p className="text-xs text-muted-foreground">Leave a blank line between paragraphs. The toolbar adds simple formatting you can see in the preview.</p>
        </div>
      )}

      {design.mode === "HTML" && <HtmlCodeEditor value={design.customHtml} onChange={(customHtml) => update({ customHtml })} />}
    </div>
  )
}
