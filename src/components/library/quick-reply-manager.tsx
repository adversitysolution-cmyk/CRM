"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { deleteQuickReply, saveQuickReply, setQuickReplyActive } from "@/actions/library"
import { REPLY_VARIABLES, unknownVariables } from "@/lib/quick-replies"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"

type Reply = { id: string; title: string; body: string; active: boolean; uses: number }

export function QuickReplyManager({ replies }: { replies: Reply[] }) {
  const [editing, setEditing] = React.useState<{ id?: string; title: string; body: string } | null>(null)
  const [pending, startTransition] = React.useTransition()
  const unknown = editing ? unknownVariables(editing.body) : []

  function save() {
    if (!editing) return
    startTransition(async () => {
      const result = await saveQuickReply(editing)
      if (result.ok) {
        toast.success("Saved")
        setEditing(null)
      } else toast.error(result.message ?? "Could not save")
    })
  }

  return (
    <div className="space-y-4">
      {!editing && (
        <Button type="button" onClick={() => setEditing({ title: "", body: "" })} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">
          <Plus className="size-3.5" /> New saved reply
        </Button>
      )}
      {editing && (
        <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <Input value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} placeholder="Title, like “EMI options”" maxLength={60} className="h-10 rounded-xl border-[#C7D1EE] text-sm" />
          <textarea value={editing.body} onChange={(event) => setEditing({ ...editing, body: event.target.value })} rows={5} maxLength={1000} placeholder="Hi {name}, we offer 3, 6 and 9 month EMI on all laptops…" className="w-full rounded-xl border border-[#C7D1EE] bg-white px-3 py-2 text-sm" />
          <p className="text-[11px] text-neutral-500">
            You can use {REPLY_VARIABLES.map((variable) => variable.token).join(", ")}. They are filled in for each customer when a telecaller picks the reply.
          </p>
          {unknown.length > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">{unknown.join(", ")} will not be filled in and would be sent to the customer as written. Check the spelling.</p>}
          <div className="flex gap-2">
            <Button type="button" disabled={pending} onClick={save} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Save reply"}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setEditing(null)} className="h-9 rounded-xl text-xs font-semibold">Cancel</Button>
          </div>
        </div>
      )}
      <ul className="space-y-2">
        {replies.map((reply) => (
          <li key={reply.id} className={`rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs ${reply.active ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground">{reply.title}</p>
                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-neutral-600">{reply.body}</p>
                <p className="mt-2 text-[11px] text-neutral-400">Used {reply.uses} {reply.uses === 1 ? "time" : "times"}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Switch checked={reply.active} aria-label="Available to the team" onCheckedChange={(next) => startTransition(async () => { await setQuickReplyActive(reply.id, next) })} />
                <button type="button" aria-label="Edit" onClick={() => setEditing({ id: reply.id, title: reply.title, body: reply.body })} className="rounded-lg p-1.5 text-neutral-500 hover:bg-[#ECF1FF]"><Pencil className="size-3.5" /></button>
                <button type="button" aria-label="Delete" onClick={() => { if (confirm(`Delete “${reply.title}”?`)) startTransition(async () => { await deleteQuickReply(reply.id) }) }} className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-3.5" /></button>
              </div>
            </div>
          </li>
        ))}
        {replies.length === 0 && !editing && <li className="rounded-2xl border border-dashed border-[#C7D1EE] p-6 text-center text-xs text-neutral-500">No saved replies yet. Start with the questions customers ask most: price, EMI, warranty, delivery, store address.</li>}
      </ul>
    </div>
  )
}
