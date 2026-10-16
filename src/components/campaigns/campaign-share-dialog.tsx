"use client"

import * as React from "react"
import { copyText } from "@/lib/copy-text"
import { toast } from "sonner"
import { Copy, Loader2, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { saveCampaignShare } from "@/actions/campaign-share"

export function CampaignShareDialog({ campaignId, initial, initialUrl }: { campaignId: string; initial: { title: string; description: string; imageUrl: string }; initialUrl: string }) {
  const [title, setTitle] = React.useState(initial.title)
  const [description, setDescription] = React.useState(initial.description)
  const [imageUrl, setImageUrl] = React.useState(initial.imageUrl)
  const [url, setUrl] = React.useState(initialUrl)
  const [pending, startTransition] = React.useTransition()
  function save() { startTransition(async () => {
    const result = await saveCampaignShare(campaignId, { title, description, imageUrl })
    if (result.ok && result.data) { setUrl(result.data.url); toast.success("Share preview saved") }
    else toast.error("message" in result ? result.message ?? "Could not save share preview" : "Could not save share preview")
  }) }
  async function copy() { if (await copyText(url)) toast.success("Share link copied"); else toast.error("Could not copy link") }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title, text: description, url }) } catch {} }
    else await copy()
  }
  return <Dialog><DialogTrigger asChild><Button type="button" variant="outline" className="rounded-xl"><Share2 className="mr-2 size-4" />Share</Button></DialogTrigger><DialogContent className="border-[#DCE3F5] sm:max-w-lg"><DialogHeader><DialogTitle>Share this campaign</DialogTitle><DialogDescription>Set the title, description, and image shown when you share a public, untracked copy of this email.</DialogDescription></DialogHeader><div className="space-y-4 py-2"><div className="space-y-2"><Label htmlFor="share-title">Title</Label><Input id="share-title" value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} /><p className="text-right text-[11px] text-neutral-500">{title.length}/60</p></div><div className="space-y-2"><Label htmlFor="share-description">Description</Label><Textarea id="share-description" value={description} maxLength={150} onChange={(event) => setDescription(event.target.value)} className="min-h-20" /><p className="text-right text-[11px] text-neutral-500">{description.length}/150</p></div><div className="space-y-2"><Label htmlFor="share-image">Image URL <span className="font-normal text-neutral-500">(optional)</span></Label><Input id="share-image" type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://yourcompany.com/offer.jpg" /></div><Button type="button" onClick={save} disabled={pending || !title.trim()} className="w-full bg-brand text-white hover:bg-brand-700">{pending && <Loader2 className="mr-2 size-4 animate-spin" />}Save share preview</Button><div className="rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] p-3"><p className="mb-2 text-xs font-semibold text-neutral-800">Public link</p><p className="truncate text-xs text-neutral-600">{url}</p><div className="mt-3 flex gap-2"><Button type="button" variant="outline" size="sm" onClick={copy}><Copy className="mr-1 size-3.5" />Copy link</Button><Button type="button" variant="outline" size="sm" onClick={share}><Share2 className="mr-1 size-3.5" />Share</Button></div></div></div></DialogContent></Dialog>
}
