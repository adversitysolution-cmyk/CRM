"use client"

import * as React from "react"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { createPipeline, type CreatePipelineResult } from "@/actions/pipelines"
import { Plus, Loader2 } from "lucide-react"

const initialState: CreatePipelineResult = { ok: false }

export function CreatePipelineDialog() {
  const [open, setOpen] = React.useState(false)
  const [state, formAction, pending] = useActionState(createPipeline, initialState)
  const router = useRouter()

  React.useEffect(() => {
    if (state.ok && state.data) {
      setOpen(false)
      router.push(`/dashboard/pipelines/${state.data.id}`)
    }
  }, [state, router])

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 shadow-sm text-xs font-semibold h-10 px-4"
      >
        <Plus className="size-3.5 mr-1.5" />
        New pipeline
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-neutral-900">New pipeline</DialogTitle>
            <DialogDescription className="text-neutral-600">
              Starts with one &quot;New&quot; stage — add more and configure them after creating it.
            </DialogDescription>
          </DialogHeader>
          <form action={formAction} className="space-y-4">
            {!state.ok && state.message && (
              <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-red-800 text-xs">
                <AlertDescription>{state.message}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="p-name" className="text-xs font-semibold text-neutral-700">
                Name
              </Label>
              <Input
                id="p-name"
                name="name"
                required
                placeholder="e.g. Admissions Pipeline"
                className="h-10 rounded-xl border-[#D8D5CD] bg-white text-sm text-neutral-900"
              />
              {!state.ok && state.fieldErrors?.name && (
                <p className="text-[11px] text-red-600">{state.fieldErrors.name[0]}</p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="rounded-xl border-[#D8D5CD] bg-white text-neutral-700 hover:bg-[#F4F1EA] text-xs font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
              >
                {pending ? <Loader2 className="size-4 animate-spin" /> : "Create pipeline"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
