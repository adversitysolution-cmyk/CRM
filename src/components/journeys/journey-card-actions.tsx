"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Copy, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { archiveJourney, duplicateJourney, updateJourneyDetails } from "@/actions/journeys"

export function JourneyCardActions({ journey, redirectOnDelete }: {
  journey: { id: string; name: string; description: string | null; status: string }
  redirectOnDelete?: string
}) {
  const [editOpen, setEditOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [name, setName] = React.useState(journey.name)
  const [description, setDescription] = React.useState(journey.description ?? "")
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  function edit() { setName(journey.name); setDescription(journey.description ?? ""); setEditOpen(true) }
  function save(event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      const result = await updateJourneyDetails(journey.id, { name, description })
      if (result.ok) { setEditOpen(false); toast.success("Journey updated"); router.refresh() }
      else toast.error(result.message ?? "Could not update journey")
    })
  }
  function duplicate() {
    startTransition(async () => {
      const result = await duplicateJourney(journey.id)
      if (result.ok && result.data) { toast.success("Draft duplicated"); router.push(`/dashboard/journeys/${result.data.id}`) }
      else toast.error("message" in result ? result.message ?? "Could not duplicate journey" : "Could not duplicate journey")
    })
  }
  function remove() {
    startTransition(async () => {
      const result = await archiveJourney(journey.id)
      if (result.ok) {
        setDeleteOpen(false); toast.success("Journey deleted")
        if (redirectOnDelete) router.push(redirectOnDelete); else router.refresh()
      } else toast.error(result.message ?? "Could not delete journey")
    })
  }
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-8 rounded-lg" aria-label={`Actions for ${journey.name}`} disabled={pending}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={edit}><Pencil className="size-4" />Edit details</DropdownMenuItem>
        <DropdownMenuItem onSelect={duplicate}><Copy className="size-4" />Duplicate as draft</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setDeleteOpen(true)} className="text-red-600 focus:text-red-600"><Trash2 className="size-4" />Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={editOpen} onOpenChange={setEditOpen}>
      <DialogContent className="border-[#DCE3F5] bg-white sm:max-w-md">
        <DialogHeader><DialogTitle>Edit journey details</DialogTitle><DialogDescription>Update the name and description.</DialogDescription></DialogHeader>
        <form onSubmit={save} className="space-y-4 pt-2">
          <div className="space-y-2"><Label htmlFor={`jname-${journey.id}`}>Journey name</Label><Input id={`jname-${journey.id}`} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className="h-10 rounded-xl" /></div>
          <div className="space-y-2"><Label htmlFor={`jdesc-${journey.id}`}>Description</Label><Input id={`jdesc-${journey.id}`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="h-10 rounded-xl" /></div>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button><Button type="submit" disabled={pending} className="bg-brand text-white hover:bg-brand-700">Save changes</Button></div>
        </form>
      </DialogContent>
    </Dialog>
    <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
      <DialogContent className="border-[#DCE3F5] bg-white sm:max-w-md">
        <DialogHeader><DialogTitle>Delete this journey?</DialogTitle><DialogDescription>“{journey.name}” will be removed from your list. Messages it already sent stay in your reports.</DialogDescription></DialogHeader>
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button><Button type="button" disabled={pending} onClick={remove} className="bg-red-600 text-white hover:bg-red-700">Delete journey</Button></div>
      </DialogContent>
    </Dialog>
  </>
}
