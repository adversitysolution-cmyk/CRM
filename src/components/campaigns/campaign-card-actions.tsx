"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Copy, MoreHorizontal, Pencil } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { duplicateCampaign, updateCampaignOrganization } from "@/actions/campaigns"

type Item = { id: string; name: string }

export function CampaignCardActions({ campaign, folders, tags }: {
  campaign: { id: string; name: string; folderId: string | null; tagIds: string[] }
  folders: Item[]; tags: Item[]
}) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState(campaign.name)
  const [folderId, setFolderId] = React.useState(campaign.folderId ?? "none")
  const [tagIds, setTagIds] = React.useState(campaign.tagIds)
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()
  function edit() { setName(campaign.name); setFolderId(campaign.folderId ?? "none"); setTagIds(campaign.tagIds); setOpen(true) }
  function save(event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      const result = await updateCampaignOrganization(campaign.id, { name, folderId: folderId === "none" ? null : folderId, tagIds })
      if (result.ok) { setOpen(false); toast.success("Campaign updated"); router.refresh() }
      else toast.error(result.message ?? "Could not update campaign")
    })
  }
  function duplicate() {
    startTransition(async () => {
      const result = await duplicateCampaign(campaign.id)
      if (result.ok && result.data) { toast.success("Draft duplicated"); router.push(`/dashboard/campaigns/${result.data.id}`) }
      else toast.error("message" in result ? result.message ?? "Could not duplicate campaign" : "Could not duplicate campaign")
    })
  }
  return <>
    <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-8 rounded-lg" aria-label={`Actions for ${campaign.name}`} disabled={pending}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-44"><DropdownMenuItem onSelect={edit}><Pencil className="size-4" />Edit details</DropdownMenuItem><DropdownMenuItem onSelect={duplicate}><Copy className="size-4" />Duplicate as draft</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="border-[#DCE3F5] bg-white sm:max-w-md"><DialogHeader><DialogTitle>Edit campaign details</DialogTitle><DialogDescription>Update the name, folder, and tags used to find this campaign.</DialogDescription></DialogHeader><form onSubmit={save} className="space-y-4 pt-2"><div className="space-y-2"><Label htmlFor={`name-${campaign.id}`}>Campaign name</Label><Input id={`name-${campaign.id}`} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className="h-10 rounded-xl" /></div><div className="space-y-2"><Label>Folder</Label><Select value={folderId} onValueChange={setFolderId}><SelectTrigger className="h-10 w-full rounded-xl"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No folder</SelectItem>{folders.map((folder) => <SelectItem key={folder.id} value={folder.id}>{folder.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Tags</Label><div className="max-h-36 overflow-y-auto rounded-xl border border-[#DCE3F5] p-2">{tags.length ? tags.map((tag) => <label key={tag.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F5F8FF]"><Checkbox checked={tagIds.includes(tag.id)} onCheckedChange={(checked) => setTagIds((prev) => checked ? [...prev, tag.id] : prev.filter((id) => id !== tag.id))} />{tag.name}</label>) : <p className="px-2 py-1.5 text-xs text-neutral-500">No tags yet</p>}</div></div><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={pending} className="bg-brand text-white hover:bg-brand-700">Save changes</Button></div></form></DialogContent></Dialog>
  </>
}
