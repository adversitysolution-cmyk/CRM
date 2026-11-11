"use client"

import * as React from "react"
import { useActionState } from "react"
import { cn } from "cn"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { createSource } from "@/actions/sources"
import type { ActionResult } from "@/actions/auth"
import { SELECTABLE_SOURCE_TYPES, SOURCE_TYPE_META } from "@/components/sources/source-types"

const initialState: ActionResult = { ok: false }

const HOLD = "hold"

export function NewSourceWizard({
  pipelines,
}: {
  pipelines: { id: string; name: string; isDefault: boolean }[]
}) {
  const [type, setType] = React.useState<(typeof SELECTABLE_SOURCE_TYPES)[number] | null>(null)
  const [state, formAction, pending] = useActionState(createSource, initialState)
  // New leads wait in the Leads list until someone adds them to a pipeline, unless a pipeline is chosen here.
  const [pipelineId, setPipelineId] = React.useState(HOLD)

  if (!type) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {SELECTABLE_SOURCE_TYPES.map((t) => {
          const meta = SOURCE_TYPE_META[t]
          const Icon = meta.icon
          return (
            <button key={t} type="button" onClick={() => setType(t)} className="text-left">
              <Card className="hover:border-primary/50 h-full transition-colors">
                <CardContent className="flex items-start gap-3 pt-6">
                  <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-md">
                    <Icon className="size-4" />
                  </div>
                  <div>
                    <p className="font-medium">{meta.label}</p>
                    <p className="text-muted-foreground text-sm">{meta.description}</p>
                  </div>
                </CardContent>
              </Card>
            </button>
          )
        })}
      </div>
    )
  }

  const meta = SOURCE_TYPE_META[type]

  return (
    <Card>
      <CardContent className="pt-6">
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="type" value={type} />
          {!state.ok && state.message && (
            <Alert variant="destructive">
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          )}
          <div className="flex items-center gap-3">
            <div className="bg-muted flex size-9 items-center justify-center rounded-md">
              <meta.icon className="size-4" />
            </div>
            <p className="font-medium">{meta.label}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Source name</Label>
            <Input id="name" name="name" placeholder="e.g. Diwali FB campaign" required />
            {!state.ok && state.fieldErrors?.name && (
              <p className="text-destructive text-sm">{state.fieldErrors.name[0]}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="pipelineId">Pipeline</Label>
            <Select value={pipelineId} onValueChange={setPipelineId}>
              <SelectTrigger id="pipelineId" className="w-full">
                <SelectValue placeholder="Choose a pipeline" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={HOLD}>Don&apos;t add to a pipeline yet (recommended)</SelectItem>
                {pipelines.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    Add to {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input type="hidden" name="pipelineId" value={pipelineId === HOLD ? "" : pipelineId} />
            <p className="text-muted-foreground text-xs">
              {pipelineId === HOLD
                ? "New leads wait in your Leads list. You choose when to add them to a pipeline."
                : "Every lead this source brings in is added straight to this pipeline's first stage."}
            </p>
          </div>
          {type === "META_LEAD_ADS" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="pageId">Page ID</Label>
                <Input id="pageId" name="pageId" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pageAccessToken">Page access token</Label>
                <Input id="pageAccessToken" name="pageAccessToken" type="password" required />
                <p className="text-muted-foreground text-xs">
                  A long-lived Page access token with lead-retrieval permission. You can rotate this
                  later by deleting and recreating the source.
                </p>
              </div>
            </>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setType(null)}>
              Back
            </Button>
            <Button type="submit" disabled={pending} className={cn("flex-1")}>
              {pending ? "Connecting…" : "Connect source"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
