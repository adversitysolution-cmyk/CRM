"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Pencil, Check, X, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { renamePipeline } from "@/actions/pipelines"

export function PipelineNameControl({ pipelineId, name }: { pipelineId: string; name: string }) {
  const [editing, setEditing] = React.useState(false)
  const [value, setValue] = React.useState(name)
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  function save() {
    const trimmed = value.trim()
    if (!trimmed || trimmed === name) {
      setEditing(false)
      setValue(name)
      return
    }
    startTransition(async () => {
      const formData = new FormData()
      formData.set("pipelineId", pipelineId)
      formData.set("name", trimmed)
      const result = await renamePipeline(undefined, formData)
      if (result.ok) {
        setEditing(false)
        router.refresh()
      } else {
        toast.error(result.message ?? "Couldn't rename pipeline")
      }
    })
  }

  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="group flex items-center gap-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900"
      >
        {name}
        <Pencil className="size-4 text-neutral-300 opacity-0 transition-opacity group-hover:opacity-100" />
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <Input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save()
          if (e.key === "Escape") {
            setEditing(false)
            setValue(name)
          }
        }}
        disabled={pending}
        className="h-10 max-w-xs rounded-xl border-[#D8D5CD] bg-white text-lg font-bold text-neutral-900"
      />
      <Button size="icon" onClick={save} disabled={pending} className="size-9 rounded-lg bg-neutral-900 hover:bg-neutral-800">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
      </Button>
      <Button
        size="icon"
        variant="outline"
        onClick={() => {
          setEditing(false)
          setValue(name)
        }}
        disabled={pending}
        className="size-9 rounded-lg border-[#D8D5CD]"
      >
        <X className="size-4" />
      </Button>
    </div>
  )
}
