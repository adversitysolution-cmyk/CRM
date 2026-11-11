"use client"

import * as React from "react"
import { navigationStore } from "@/lib/navigation-store"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { Mail, MessageCircle, MessageSquare, Plus, ArrowLeft, Loader2, Folder, Tag } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useSetupPrompt } from "@/components/setup/setup-prompt"
import { createCampaign, type CreateCampaignResult } from "@/actions/campaigns"

const initialState: CreateCampaignResult = { ok: false }

type Item = { id: string; name: string }

export function CreateCampaignDialog({ folders, tags, label = "Create campaign" }: { folders: Item[]; tags: Item[]; label?: string }) {
  const [open, setOpen] = React.useState(false)
  const [step, setStep] = React.useState<"channel" | "details">("channel")
  const [folderId, setFolderId] = React.useState("none")
  const [selectedTags, setSelectedTags] = React.useState<string[]>([])
  const [state, formAction, pending] = useActionState(createCampaign, initialState)
  const router = useRouter()
  const { prompt, dialog: setupDialog } = useSetupPrompt()

  React.useEffect(() => {
    if (!state.ok && state.setup) { setOpen(false); prompt(state.setup) }
    if (state.ok && state.data) {
      setOpen(false)
      { const to = `/dashboard/campaigns/${state.data.id}`; navigationStore.set(to); router.push(to) }
    }
  }, [state, router, prompt])

  return <>
    {setupDialog}
    <Button onClick={() => { setStep("channel"); setOpen(true) }} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-sm hover:bg-brand-700">
      <Plus className="mr-1.5 size-4" />{label}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="border-[#DCE3F5] bg-[#FFFFFF] sm:max-w-lg">
        {step === "channel" ? <>
          <DialogHeader>
            <DialogTitle className="text-xl text-foreground">What would you like to create?</DialogTitle>
            <DialogDescription>Choose a channel for this campaign.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 pt-3">
            <button type="button" onClick={() => setStep("details")} className="group flex w-full items-center gap-4 rounded-2xl border border-[#C7D1EE] bg-white p-4 text-left shadow-2xs transition-colors hover:border-brand hover:bg-[#F5F8FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <span className="flex size-11 items-center justify-center rounded-xl bg-[#E9EEFC] text-foreground"><Mail className="size-5" /></span>
              <span className="flex-1"><span className="block text-sm font-semibold text-foreground">Email campaign</span><span className="mt-0.5 block text-xs text-neutral-500">Create an email for your existing leads</span></span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">Available</span>
            </button>
            {[{ icon: MessageCircle, name: "WhatsApp" }, { icon: MessageSquare, name: "SMS" }].map(({ icon: Icon, name }) => <div key={name} className="flex items-center gap-4 rounded-2xl border border-[#E9E6DF] bg-[#F3F6FF] p-4 opacity-70">
              <span className="flex size-11 items-center justify-center rounded-xl bg-white text-neutral-500"><Icon className="size-5" /></span>
              <span className="flex-1 text-sm font-semibold text-neutral-700">{name}</span>
              <span className="text-[11px] text-neutral-500">Coming later</span>
            </div>)}
          </div>
        </> : <>
          <DialogHeader>
            <button type="button" onClick={() => setStep("channel")} className="mb-2 inline-flex w-fit items-center gap-1 text-xs font-medium text-neutral-500 hover:text-foreground"><ArrowLeft className="size-3.5" />Channels</button>
            <DialogTitle className="text-xl text-foreground">New email campaign</DialogTitle>
            <DialogDescription>Name your draft and organize it. Sender, audience, subject, and design follow in the next setup stages.</DialogDescription>
          </DialogHeader>
          <form action={formAction} className="space-y-5 pt-3">
            <div className="space-y-2"><Label htmlFor="campaign-name">Campaign name</Label><Input id="campaign-name" name="name" required maxLength={120} placeholder="Diwali offer 2026" className="h-10 rounded-xl bg-white" />{!state.ok && state.fieldErrors?.name && <p className="text-xs text-red-700">{state.fieldErrors.name[0]}</p>}</div>
            <div className="space-y-2"><Label htmlFor="campaign-folder" className="flex items-center gap-2"><Folder className="size-3.5" />Folder <span className="font-normal text-neutral-500">(optional)</span></Label><input type="hidden" name="folderId" value={folderId === "none" ? "" : folderId} /><Select value={folderId} onValueChange={setFolderId}><SelectTrigger id="campaign-folder" className="h-10 w-full rounded-xl bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No folder</SelectItem>{folders.map((folder) => <SelectItem key={folder.id} value={folder.id}>{folder.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label className="flex items-center gap-2"><Tag className="size-3.5" />Tags <span className="font-normal text-neutral-500">(optional)</span></Label>{selectedTags.map((id) => <input key={id} type="hidden" name="tagIds" value={id} />)}<div className="max-h-36 overflow-y-auto rounded-xl border border-[#DCE3F5] bg-white p-2">{tags.length ? tags.map((tag) => <label key={tag.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F5F8FF]"><Checkbox checked={selectedTags.includes(tag.id)} onCheckedChange={(checked) => setSelectedTags((prev) => checked ? [...prev, tag.id] : prev.filter((id) => id !== tag.id))} />{tag.name}</label>) : <p className="px-2 py-1.5 text-xs text-neutral-500">No tags yet. Create one from the campaign library.</p>}</div></div>
            {!state.ok && state.message && <p role="alert" className="text-xs text-red-700">{state.message}</p>}
            <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button><Button type="submit" disabled={pending} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending && <Loader2 className="mr-2 size-4 animate-spin" />}Create draft</Button></div>
          </form>
        </>}
      </DialogContent>
    </Dialog>
  </>
}
