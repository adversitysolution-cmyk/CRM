"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { Copy, Wand2 } from "lucide-react"
import { toast } from "sonner"
import { copyText } from "@/lib/copy-text"
import { Button } from "@/components/ui/button"

const CodeMirrorEditor = dynamic(() => import("@/components/email/code-mirror-editor"), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-xl border border-border bg-brand-50" aria-label="Loading editor" />,
})

const IMAGE_SNIPPET = `<img src="https://your-site.com/images/banner.jpg" alt="Describe the picture" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0">`

export const STARTER_HTML = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f6ff">
  <tr>
    <td align="center" style="padding:32px 16px">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:12px">
        <tr>
          <td style="padding:32px;font-family:Arial,Helvetica,sans-serif;color:#0b1020">
            <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3">Your headline</h1>
            <p style="margin:0 0 20px;font-size:16px;line-height:1.6">Write your message here.</p>
            <a href="https://example.com" style="display:inline-block;background-color:#1212c8;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 22px;border-radius:8px">Call to action</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`

/** A real code editor (line numbers, tag highlighting, auto-closing tags) for pasting or writing email HTML. */
export function HtmlCodeEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="html-source" className="text-sm font-semibold text-foreground">HTML source</label>
        {!value.trim() && <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg border-brand text-xs text-brand hover:bg-brand-50" onClick={() => onChange(STARTER_HTML)}><Wand2 className="mr-1.5 size-3.5" />Insert a starter template</Button>}
      </div>
      <div className="overflow-hidden rounded-xl border border-border focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
        <CodeMirrorEditor value={value} onChange={onChange} />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">Paste any email HTML. Your CSS is copied onto the elements the way email apps need it. Scripts, forms and embedded media are removed. The preview shows exactly what gets sent.</p>
      <details className="rounded-xl border border-border bg-brand-50/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <summary className="cursor-pointer text-xs font-semibold text-foreground">How to add images and styling</summary>
        <div className="mt-2 space-y-2">
          <p><strong className="text-foreground">Images.</strong> Add an image tag where you want the picture, with the full web address of the image. The image has to be on a public <code className="rounded bg-white px-1">https://</code> address, for example your website or an image host. Images pasted from your computer, or links to private files, will not show for your readers.</p>
          <div className="flex flex-wrap items-start gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-2 py-1.5 text-[11px] text-foreground">{IMAGE_SNIPPET}</code>
            <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 rounded-lg text-xs" onClick={async () => { if (await copyText(IMAGE_SNIPPET)) toast.success("Image tag copied. Paste it into the HTML above."); else toast.error("Could not copy. Select the tag and copy it.") }}><Copy className="mr-1.5 size-3.5" />Copy</Button>
          </div>
          <p><strong className="text-foreground">Styling.</strong> Write styles directly on each element with <code className="rounded bg-white px-1">style=&quot;…&quot;</code>. If you use a <code className="rounded bg-white px-1">&lt;style&gt;</code> block, its rules are copied onto the elements for you, which is how email apps need them. Rules that depend on screen size (<code className="rounded bg-white px-1">@media</code>) cannot be kept in email. Use <code className="rounded bg-white px-1">max-width:100%</code> and <code className="rounded bg-white px-1">width:100%</code> so images and tables shrink on phones.</p>
        </div>
      </details>
    </div>
  )
}
