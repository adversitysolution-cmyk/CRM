"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Check, Mail, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { deleteEnquiry, resendEnquiryLink, setEnquiryStatus } from "@/actions/enquiries"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export function EnquiryRowActions({ id, name, status, canEmail, emailed }: { id: string; name: string; status: "OPEN" | "CLOSED"; canEmail: boolean; emailed: boolean }) {
  const router = useRouter()
  const [confirming, setConfirming] = React.useState(false)
  async function run(action: () => Promise<{ ok: boolean; message?: string }>, done: string) {
    const result = await action()
    if (!result.ok) return toast.error(result.message ?? "Something went wrong")
    toast.success(done)
    router.refresh()
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${name}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canEmail && status === "OPEN" && (
            <DropdownMenuItem onSelect={() => void run(() => resendEnquiryLink(id), "Email sent")}><Mail className="size-4" /> {emailed ? "Send the link again" : "Send the link now"}</DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => void run(() => setEnquiryStatus(id, status === "OPEN" ? "CLOSED" : "OPEN"), status === "OPEN" ? "Closed" : "Reopened")}>
            {status === "OPEN" ? <><Check className="size-4" /> Mark as done</> : <><RotateCcw className="size-4" /> Reopen</>}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}><Trash2 className="size-4" /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete {name}?</AlertDialogTitle><AlertDialogDescription>They are removed from the list for good, and will not be told when it arrives.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => void run(() => deleteEnquiry(id), "Deleted")}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
