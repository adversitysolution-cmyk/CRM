"use client"

import * as React from "react"
import { navigationStore } from "@/lib/navigation-store"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createJourney, type CreateJourneyResult } from "@/actions/journeys"

const initialState: CreateJourneyResult = { ok: false }

export function CreateJourneyDialog({ label = "New journey" }: { label?: string }) {
  const [open, setOpen] = React.useState(false)
  const [state, formAction, pending] = useActionState(createJourney, initialState)
  const router = useRouter()

  React.useEffect(() => {
    if (state.ok && state.data) {
      setOpen(false)
      { const to = `/dashboard/journeys/${state.data.id}`; navigationStore.set(to); router.push(to) }
    }
  }, [state, router])

  const fieldErrors = !state.ok ? state.fieldErrors : undefined
  return <>
    <Button onClick={() => setOpen(true)} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-sm hover:bg-brand-700">
      <Plus className="mr-1.5 size-4" />{label}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="border-[#DCE3F5] bg-[#FFFFFF] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl text-foreground">New journey</DialogTitle>
          <DialogDescription>Name your automated workflow. You will design the steps next.</DialogDescription>
        </DialogHeader>
        <form action={formAction} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="journey-name">Journey name</Label>
            <Input id="journey-name" name="name" required maxLength={120} placeholder="e.g. New enquiry follow-up" className="h-10 rounded-xl" autoFocus />
            {fieldErrors?.name && <p className="text-xs text-red-600">{fieldErrors.name[0]}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="journey-description">Description <span className="font-normal text-neutral-500">(optional)</span></Label>
            <Input id="journey-description" name="description" maxLength={500} placeholder="What is this journey for?" className="h-10 rounded-xl" />
            {fieldErrors?.description && <p className="text-xs text-red-600">{fieldErrors.description[0]}</p>}
          </div>
          {!state.ok && state.message && <p role="alert" className="text-xs text-red-600">{state.message}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending} className="bg-brand text-white hover:bg-brand-700">
              {pending && <Loader2 className="mr-1.5 size-4 animate-spin" />}Create journey
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </>
}
