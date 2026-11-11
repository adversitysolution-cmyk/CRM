"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { disconnectWhatsApp, refreshWhatsAppAccount, setWhatsAppPaused, updateWhatsAppToken } from "@/actions/whatsapp-settings"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export function WhatsAppAccountControls({ accountId, status, canUpdateToken = false }: { accountId: string; status: "CONNECTED" | "DISCONNECTED" | "ERROR" | "PAUSED"; canUpdateToken?: boolean }) {
  const [editing, setEditing] = React.useState(false)
  const [token, setToken] = React.useState("")
  const [secret, setSecret] = React.useState("")
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [confirming, setConfirming] = React.useState(false)
  const run = (action: () => Promise<{ ok: boolean; message?: string }>, done: string) =>
    startTransition(async () => {
      const result = await action()
      if (!result.ok) return void toast.error(result.message ?? "Something went wrong")
      toast.success(done)
      router.refresh()
    })
  if (status === "DISCONNECTED") return <span className="text-[11px] text-neutral-500">Disconnected. Ask LeadHub to connect it again.</span>
  return (
    <>
      <div className="flex gap-2">
        <Button variant="outline" disabled={pending} onClick={() => run(() => refreshWhatsAppAccount(accountId), "Updated from Meta")} className="h-9 rounded-xl border-[#C7D1EE] text-xs font-semibold">Refresh from Meta</Button>
        {(status === "CONNECTED" || status === "PAUSED") && (
          <Button variant="outline" disabled={pending} onClick={() => run(() => setWhatsAppPaused(accountId, status === "CONNECTED"), status === "CONNECTED" ? "Paused. Nothing will be sent" : "Resumed")} className="h-9 rounded-xl border-[#C7D1EE] text-xs font-semibold">
            {status === "CONNECTED" ? "Pause sending" : "Resume sending"}
          </Button>
        )}
        {canUpdateToken && <Button variant="outline" disabled={pending} onClick={() => setEditing((open) => !open)} className="h-9 rounded-xl border-[#C7D1EE] text-xs font-semibold">Update token</Button>}
        <Button variant="outline" disabled={pending} onClick={() => setConfirming(true)} className="h-9 rounded-xl border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50">Disconnect</Button>
      </div>
      {editing && (
        <form className="mt-3 w-full space-y-2 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3" onSubmit={(event) => { event.preventDefault(); startTransition(async () => { const result = await updateWhatsAppToken(accountId, { token, appSecret: secret || undefined }); if (!result.ok) return void toast.error(result.message ?? "Could not update"); toast.success(result.data?.warnings.length ? `Updated. ${result.data.warnings[0]}` : "Token updated"); setToken(""); setSecret(""); setEditing(false); router.refresh() }) }}>
          <Input type="password" autoComplete="off" spellCheck={false} placeholder="New access token" value={token} onChange={(event) => setToken(event.target.value)} className="h-9 rounded-lg font-mono text-xs" />
          <Input type="password" autoComplete="off" spellCheck={false} placeholder="App secret (only if it changed)" value={secret} onChange={(event) => setSecret(event.target.value)} className="h-9 rounded-lg font-mono text-xs" />
          <Button type="submit" disabled={pending || !token} className="h-9 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">Check and save</Button>
        </form>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect this number?</AlertDialogTitle>
            <AlertDialogDescription>Nobody on your team will be able to send WhatsApp messages from it, and new replies will stop arriving. Your chat history stays. LeadHub can connect the number again later.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(() => disconnectWhatsApp(accountId), "Disconnected")}>Disconnect</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
