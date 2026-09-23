"use client"

import { useActionState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { createStage } from "@/actions/pipelines"
import type { ActionResult } from "@/actions/auth"
import { Plus, Loader2 } from "lucide-react"

const initialState: ActionResult = { ok: false }

export function AddStageForm({ pipelineId }: { pipelineId: string }) {
  const [state, formAction, pending] = useActionState(createStage, initialState)
  const formRef = useRef<HTMLFormElement>(null)
  const router = useRouter()

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset()
      router.refresh()
    }
  }, [state, router])

  return (
    <form ref={formRef} action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="pipelineId" value={pipelineId} />
      <Input
        name="name"
        required
        placeholder="New stage name"
        className="h-10 max-w-xs rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
      />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold px-4"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-3.5 mr-1" />}
        Add stage
      </Button>
      {!state.ok && state.message && <p className="text-[11px] text-red-600">{state.message}</p>}
    </form>
  )
}
