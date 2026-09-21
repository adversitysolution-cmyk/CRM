"use client"

import * as React from "react"
import { useActionState } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { CopyButton } from "@/components/copy-button"
import { createApiKey, type CreateApiKeyResult } from "@/actions/api-keys"

const initialState: CreateApiKeyResult = { ok: false }

export function CreateApiKeyDialog() {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [state, formAction, pending] = useActionState(createApiKey, initialState)

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next && state.ok) {
      router.refresh()
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" />
          Create API key
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{state.ok ? "API key created" : "Create API key"}</DialogTitle>
          <DialogDescription>
            {state.ok
              ? "Copy this key now — you won't see it again."
              : "Name it after the application that will use it."}
          </DialogDescription>
        </DialogHeader>

        {state.ok ? (
          <div className="space-y-3">
            <Alert>
              <AlertTitle>You won&apos;t see this again</AlertTitle>
              <AlertDescription className="mt-2 break-all font-mono text-xs">
                {state.fullKey}
              </AlertDescription>
            </Alert>
            <CopyButton value={state.fullKey} label="Copy key" />
          </div>
        ) : (
          <form action={formAction} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" placeholder="e.g. Billing app" required />
              {!state.ok && state.fieldErrors?.name && (
                <p className="text-destructive text-sm">{state.fieldErrors.name[0]}</p>
              )}
            </div>
            <DialogFooter>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating…" : "Create key"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
