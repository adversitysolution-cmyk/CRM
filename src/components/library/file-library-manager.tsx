"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { FileText, Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react"
import { removeLibraryFile, updateLibraryFile } from "@/actions/library"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type LibraryItem = { id: string; title: string; description: string; fileName: string; isImage: boolean; size: string; added: string; sent: number; opens: number }

export function FileLibraryManager({ files }: { files: LibraryItem[] }) {
  const router = useRouter()
  const input = React.useRef<HTMLInputElement>(null)
  const [title, setTitle] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [uploading, setUploading] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const [editing, setEditing] = React.useState<{ id: string; title: string; description: string } | null>(null)

  async function upload() {
    const file = input.current?.files?.[0]
    if (!file) return toast.error("Choose a PDF, JPG or PNG file first")
    if (file.size > 8 * 1024 * 1024) return toast.error("That file is too large. The limit is 8 MB.")
    setUploading(true)
    try {
      const form = new FormData()
      form.set("file", file)
      form.set("title", title)
      form.set("description", description)
      const response = await fetch("/api/library/upload", { method: "POST", body: form })
      const result = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null
      if (response.ok && result?.ok) {
        toast.success("Added to the library")
        setTitle("")
        setDescription("")
        if (input.current) input.current.value = ""
        router.refresh()
      } else toast.error(result?.message ?? "Could not upload the file")
    } catch {
      toast.error("Could not reach the server. Try again.")
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <p className="text-sm font-bold text-foreground">Add a file</p>
        <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#ECF1FF] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-brand" />
        <div className="grid gap-2 sm:grid-cols-2">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title (optional), like “Price list October”" maxLength={80} className="h-10 rounded-xl border-[#C7D1EE] text-xs" />
          <Input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Short note (optional)" maxLength={200} className="h-10 rounded-xl border-[#C7D1EE] text-xs" />
        </div>
        <p className="text-[11px] text-neutral-500">PDF, JPG or PNG, up to 8 MB.</p>
        <Button type="button" disabled={uploading} onClick={() => void upload()} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-3.5" />} Upload
        </Button>
      </div>

      <ul className="space-y-2">
        {files.map((file) => (
          <li key={file.id} className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
            {editing?.id === file.id ? (
              <div className="space-y-2">
                <Input value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} maxLength={80} className="h-9 rounded-lg border-[#C7D1EE] text-xs" />
                <Input value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} maxLength={200} placeholder="Short note" className="h-9 rounded-lg border-[#C7D1EE] text-xs" />
                <div className="flex gap-2">
                  <Button type="button" size="sm" disabled={pending} onClick={() => startTransition(async () => { const result = await updateLibraryFile(editing); if (result.ok) { setEditing(null); router.refresh() } else toast.error(result.message ?? "Could not save") })} className="h-8 rounded-lg bg-brand text-xs font-semibold text-white">Save</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)} className="h-8 rounded-lg text-xs font-semibold">Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#E8EDFB]">{file.isImage ? <ImageIcon className="size-4" /> : <FileText className="size-4" />}</div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">{file.title}</p>
                    <p className="truncate text-xs text-neutral-500">{file.description || file.fileName}</p>
                    <p className="mt-1 text-[11px] text-neutral-400">{file.size} · added {file.added} · sent as a link {file.sent} {file.sent === 1 ? "time" : "times"}, opened {file.opens} {file.opens === 1 ? "time" : "times"}</p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => setEditing({ id: file.id, title: file.title, description: file.description })} className="rounded-lg px-2 py-1 text-[11px] font-semibold text-brand hover:bg-[#ECF1FF]">Rename</button>
                  <button type="button" aria-label="Remove" onClick={() => { if (confirm(`Remove “${file.title}”? Links already sent for it will stop working.`)) startTransition(async () => { const result = await removeLibraryFile(file.id); if (result.ok) router.refresh(); else toast.error(result.message ?? "Could not remove") }) }} className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            )}
          </li>
        ))}
        {files.length === 0 && <li className="rounded-2xl border border-dashed border-[#C7D1EE] p-6 text-center text-xs text-neutral-500">No files yet. Upload your price list to start.</li>}
      </ul>
    </div>
  )
}
