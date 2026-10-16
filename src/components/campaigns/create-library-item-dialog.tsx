"use client"

import * as React from "react"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { FolderPlus, Loader2, Tag } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createCampaignFolder, createCampaignTag } from "@/actions/campaigns"
import type { ActionResult } from "@/actions/auth"

const initial: ActionResult<{ id: string }> = { ok: false }

export function CreateLibraryItemDialog({ kind }: { kind: "folder" | "tag" }) {
  const [open, setOpen] = React.useState(false)
  const [state, action, pending] = useActionState(kind === "folder" ? createCampaignFolder : createCampaignTag, initial)
  const router = useRouter()
  React.useEffect(() => { if (state.ok) { setOpen(false); router.refresh() } }, [state, router])
  const label = kind === "folder" ? "folder" : "tag"
  return <>
    <Button variant="outline" onClick={() => setOpen(true)} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold text-neutral-800 hover:bg-[#F5F8FF]">{kind === "folder" ? <FolderPlus className="mr-1.5 size-4" /> : <Tag className="mr-1.5 size-4" />}New {label}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="border-[#DCE3F5] bg-white sm:max-w-sm"><DialogHeader><DialogTitle>Create {label}</DialogTitle><DialogDescription>{kind === "folder" ? "Keep related campaigns together." : "Use tags to find campaigns across folders."}</DialogDescription></DialogHeader><form action={action} className="space-y-4 pt-3"><div className="space-y-2"><Label htmlFor={`${kind}-name`}>{kind === "folder" ? "Folder" : "Tag"} name</Label><Input id={`${kind}-name`} name="name" required maxLength={120} autoComplete="off" className="h-10 rounded-xl" /></div>{!state.ok && state.message && <p role="alert" className="text-xs text-red-700">{state.message}</p>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={pending} className="bg-brand text-white hover:bg-brand-700">{pending && <Loader2 className="mr-2 size-4 animate-spin" />}Create</Button></div></form></DialogContent></Dialog>
  </>
}
