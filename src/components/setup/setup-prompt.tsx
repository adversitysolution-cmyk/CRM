"use client"

import * as React from "react"
import Link from "next/link"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import type { SetupRedirect } from "@/lib/setup-rules"

const TITLE = { email: "Set up email first", whatsapp: "Set up WhatsApp first", template: "Get a template approved first", pipeline: "Create a pipeline first" } as const

/**
 * A small "do this first" window. Features call prompt(redirect) when the server (or the page) says something they need is not set up,
 * and the person is offered the one page that fixes it. Work already typed stays where it is.
 */
export function useSetupPrompt() {
  const [redirect, setRedirect] = React.useState<SetupRedirect | null>(null)
  const dialog = (
    <AlertDialog open={redirect !== null} onOpenChange={(open) => { if (!open) setRedirect(null) }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{redirect ? TITLE[redirect.need] : ""}</AlertDialogTitle>
          <AlertDialogDescription>{redirect?.message} Your work here is kept, so you can come back and carry on.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not now</AlertDialogCancel>
          {redirect && <AlertDialogAction asChild><Link href={redirect.href}>{redirect.action}</Link></AlertDialogAction>}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
  return { prompt: setRedirect, dialog }
}
