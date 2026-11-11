"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { saveDynamicQr } from "@/actions/qr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function DynamicQrForm({ initial }: { initial?: { id: string; name: string; destinationUrl: string; status: "ACTIVE" | "PAUSED" } }) {
  const router = useRouter()
  const [name, setName] = React.useState(initial?.name ?? "")
  const [destinationUrl, setDestinationUrl] = React.useState(initial?.destinationUrl ?? "")
  const [status, setStatus] = React.useState(initial?.status ?? "ACTIVE")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  return <form className="space-y-5 rounded-2xl border border-[#DCE3F5] bg-white p-5" onSubmit={(event) => {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await saveDynamicQr({ id: initial?.id, name, destinationUrl, status })
      if (!result.ok || !result.data) { setError(result.ok ? "Could not save" : (result.message ?? "Could not save")); return }
      toast.success(initial ? "Saved" : "Dynamic QR code created")
      router.push(`/dashboard/qr/${result.data.id}`)
      router.refresh()
    })
  }}>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="space-y-1.5"><Label htmlFor="dynamic-name">QR name</Label><Input id="dynamic-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Store window poster" required /></div>
    <div className="space-y-1.5"><Label htmlFor="dynamic-url">Destination HTTPS link</Label><Input id="dynamic-url" type="url" value={destinationUrl} onChange={(event) => setDestinationUrl(event.target.value)} maxLength={2048} placeholder="https://maps.google.com/..." required /><p className="text-xs text-neutral-500">You can change this link later without reprinting the QR code.</p></div>
    {initial && <div className="space-y-1.5"><Label htmlFor="dynamic-status">Status</Label><select id="dynamic-status" className="h-10 w-full rounded-md border px-3" value={status} onChange={(event) => setStatus(event.target.value as "ACTIVE" | "PAUSED")}><option value="ACTIVE">Active</option><option value="PAUSED">Paused</option></select></div>}
    <div className="flex gap-2"><Button asChild variant="outline"><Link href="/dashboard/qr">Cancel</Link></Button><Button type="submit" disabled={pending || !name.trim() || !destinationUrl.trim()}>{pending ? "Saving…" : initial ? "Save changes" : "Create dynamic QR"}</Button></div>
  </form>
}
