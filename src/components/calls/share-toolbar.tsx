"use client"

import * as React from "react"
import { toast } from "sonner"
import { FileText, Image as ImageIcon, Link2, Loader2, MessageSquareText, Package, Paperclip } from "lucide-react"
import { createShareLink, getShareOptions, recordReplyUse, type ShareOptions } from "@/actions/lead-sharing"

type Panel = "replies" | "products" | "files" | null

/**
 * The shelf under a message box: saved replies, product links and files, set up by the owner and used here in one click.
 * A reply or a link is added to the message so it can be edited before sending. A file can be sent straight away when allowed.
 */
export function ShareToolbar({ leadId, onInsert, onSendFile, sendingFile = false }: { leadId: string; onInsert: (text: string) => void; onSendFile?: (fileId: string, caption: string) => void; sendingFile?: boolean }) {
  const [panel, setPanel] = React.useState<Panel>(null)
  const [options, setOptions] = React.useState<ShareOptions | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [busy, setBusy] = React.useState<string | null>(null)

  async function open(next: Exclude<Panel, null>) {
    setQuery("")
    if (panel === next) return setPanel(null)
    setPanel(next)
    if (options || loading) return
    setLoading(true)
    const result = await getShareOptions(leadId)
    setLoading(false)
    if (result.ok && result.data) setOptions(result.data)
    else {
      toast.error(result.ok ? "Could not load your saved items" : (result.message ?? "Could not load your saved items"))
      setPanel(null)
    }
  }

  async function addLink(kind: "PRODUCT" | "FILE", id: string) {
    setBusy(id)
    const result = await createShareLink({ kind, leadId, id })
    setBusy(null)
    if (!result.ok) return toast.error(result.message ?? "Could not make the link")
    if (!result.data) return toast.error("Could not make the link")
    onInsert(`${result.data.label}: ${result.data.url}`)
    toast.success("Link added to your message. We will tell you when they open it.")
    setPanel(null)
  }

  const needle = query.trim().toLowerCase()
  const match = (text: string) => !needle || text.toLowerCase().includes(needle)
  const tab = (value: Exclude<Panel, null>, label: string, Icon: typeof Paperclip) => (
    <button type="button" onClick={() => void open(value)} className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold ${panel === value ? "border-brand bg-[#ECF1FF] text-brand" : "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}>
      <Icon className="size-3" /> {label}
    </button>
  )

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {tab("replies", "Saved replies", MessageSquareText)}
        {tab("products", "Product link", Package)}
        {tab("files", "File", Paperclip)}
      </div>
      {panel && (
        <div className="space-y-2 rounded-xl border border-[#DCE3F5] bg-white p-2.5">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" className="h-8 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs" />
          {loading && <p className="flex items-center gap-1.5 text-[11px] text-neutral-500"><Loader2 className="size-3 animate-spin" /> Loading</p>}
          {options && panel === "replies" && (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {options.replies.filter((reply) => match(reply.title + reply.text)).map((reply) => (
                <li key={reply.id}>
                  <button type="button" onClick={() => { onInsert(reply.text); void recordReplyUse(leadId, reply.id); setPanel(null) }} className="w-full rounded-lg bg-[#F5F8FF] px-2.5 py-2 text-left hover:bg-[#ECF1FF]">
                    <p className="text-xs font-semibold text-foreground">{reply.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-neutral-500">{reply.text}</p>
                  </button>
                </li>
              ))}
              {options.replies.length === 0 && <li className="text-[11px] text-neutral-500">No saved replies yet. An owner or admin can add them under WhatsApp, then Saved replies.</li>}
            </ul>
          )}
          {options && panel === "products" && (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {options.products.filter((product) => match(product.name)).map((product) => (
                <li key={product.id}>
                  <button type="button" disabled={busy !== null} onClick={() => void addLink("PRODUCT", product.id)} className="flex w-full items-center justify-between gap-2 rounded-lg bg-[#F5F8FF] px-2.5 py-2 text-left hover:bg-[#ECF1FF] disabled:opacity-60">
                    <span className="text-xs font-semibold text-foreground">{product.name}</span>
                    {busy === product.id ? <Loader2 className="size-3 animate-spin" /> : <Link2 className="size-3 text-neutral-500" />}
                  </button>
                </li>
              ))}
              {options.products.length === 0 && <li className="text-[11px] text-neutral-500">No active products yet.</li>}
            </ul>
          )}
          {options && panel === "files" && (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {options.files.filter((file) => match(file.title + file.description)).map((file) => (
                <li key={file.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#F5F8FF] px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 truncate text-xs font-semibold text-foreground">{file.isImage ? <ImageIcon className="size-3 shrink-0" /> : <FileText className="size-3 shrink-0" />} {file.title}</p>
                    <p className="truncate text-[11px] text-neutral-500">{file.description || file.size}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {onSendFile && (
                      <button type="button" disabled={sendingFile || busy !== null} onClick={() => { onSendFile(file.id, ""); setPanel(null) }} className="rounded-md bg-brand px-2 py-1 text-[11px] font-semibold text-white hover:bg-brand-700 disabled:opacity-60">Send file</button>
                    )}
                    <button type="button" disabled={busy !== null} onClick={() => void addLink("FILE", file.id)} className="rounded-md border border-[#C7D1EE] bg-white px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-[#ECF1FF] disabled:opacity-60">{busy === file.id ? "…" : "Add link"}</button>
                  </div>
                </li>
              ))}
              {options.files.length === 0 && <li className="text-[11px] text-neutral-500">No files yet. An owner or admin can upload a price list under WhatsApp, then File library.</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
