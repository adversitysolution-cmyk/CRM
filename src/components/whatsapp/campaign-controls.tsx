"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { changeWhatsAppCampaign } from "@/actions/whatsapp-campaigns"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export function CampaignControls({ id, status }: { id: string; status: string }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [cancelling, setCancelling] = React.useState(false)
  const run = (action: "PAUSE" | "RESUME" | "CANCEL", done: string) =>
    startTransition(async () => {
      const result = await changeWhatsAppCampaign(id, action)
      if (!result.ok) return void toast.error(result.message ?? "Could not change the campaign")
      toast.success(done)
      setCancelling(false)
      router.refresh()
    })
  // The report refreshes itself while messages are still going out.
  React.useEffect(() => {
    if (status !== "SENDING") return
    const timer = setInterval(() => router.refresh(), 15_000)
    return () => clearInterval(timer)
  }, [status, router])
  if (status === "COMPLETED" || status === "CANCELLED") return null
  return (
    <>
      <div className="flex gap-2">
        {(status === "SENDING" || status === "SCHEDULED") && <Button variant="outline" disabled={pending} onClick={() => run("PAUSE", "Paused. Nothing more will be sent until you resume")} className="h-9 rounded-xl border-[#C7D1EE] text-xs font-semibold">Pause</Button>}
        {status === "PAUSED" && <Button disabled={pending} onClick={() => run("RESUME", "Resumed")} className="h-9 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Resume</Button>}
        <Button variant="outline" disabled={pending} onClick={() => setCancelling(true)} className="h-9 rounded-xl border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50">Cancel campaign</Button>
      </div>
      <AlertDialog open={cancelling} onOpenChange={setCancelling}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this campaign?</AlertDialogTitle>
            <AlertDialogDescription>Nothing more will be sent. People who already got the message keep it, and it cannot be taken back. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => run("CANCEL", "Cancelled")}>Cancel campaign</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
