"use client"

import * as React from "react"
import { useActionState } from "react"
import { Plus, Loader2 } from "lucide-react"
import { createTeam, type CreateTeamResult } from "@/actions/teams"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const initialState: CreateTeamResult = { ok: false }

export function AddTeamDialog() {
  const [open, setOpen] = React.useState(false)
  return <>
    <Button variant="outline" onClick={() => setOpen(true)} className="h-10 rounded-xl border-[#D8D5CD] text-xs font-semibold">
      <Plus className="mr-1.5 size-3.5" /> Create business team
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      {open && <AddTeamDialogContent onClose={() => setOpen(false)} />}
    </Dialog>
  </>
}

function AddTeamDialogContent({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState(createTeam, initialState)
  React.useEffect(() => { if (state.ok) onClose() }, [state.ok, onClose])

  return (
    <DialogContent className="rounded-2xl border-[#E2DFD8] bg-white sm:max-w-sm">
        <DialogHeader><DialogTitle>Create business team</DialogTitle><DialogDescription>Members in this team can receive leads from stages assigned to it.</DialogDescription></DialogHeader>
        <form action={action} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="team-name">Team name</Label><Input id="team-name" name="name" required placeholder="e.g. IT Business Development" />
          {!state.ok && state.fieldErrors?.name && <p className="text-xs text-red-600">{state.fieldErrors.name[0]}</p>}</div>
          <DialogFooter><Button type="submit" disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : "Create team"}</Button></DialogFooter>
        </form>
    </DialogContent>
  )
}
