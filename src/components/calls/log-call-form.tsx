"use client"

import * as React from "react"
import { useActionState } from "react"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { FollowUpPicker } from "@/components/calls/follow-up-picker"
import { logCall, type LogCallResult } from "@/actions/calls"
import { CALL_OUTCOMES, OUTCOME_LABEL } from "@/lib/lead-stage"
import { Loader2, PhoneCall } from "lucide-react"

const initialState: LogCallResult = { ok: false }

export type LogCallStageOption = { id: string; name: string; color: string }

export function LogCallForm({
    leadId,
    stages,
    currentStageId,
}: {
    leadId: string
    stages: LogCallStageOption[]
    currentStageId: string | null
}) {
    const [state, formAction, pending] = useActionState(logCall, initialState)
    const defaultStageId = currentStageId ?? stages[0]?.id ?? ""
    const [stageId, setStageId] = React.useState(defaultStageId)
    const [outcome, setOutcome] = React.useState("CONNECTED")

    return (
        <form
            action={formAction}
            key={state.ok ? Math.random() : "form"}
            className="space-y-4"
        >
            <input type="hidden" name="leadId" value={leadId} />

            {state.ok && !state.data?.ownershipTransferred && (
                <Alert className="border-emerald-200 bg-emerald-50 text-emerald-800 text-xs">
                    <AlertDescription>Call logged{state.data?.toStageName ? ` · lead is now in ${state.data.toStageName}` : ""}.</AlertDescription>
                </Alert>
            )}
            {!state.ok && state.message && (
                <Alert variant="destructive" className="border-red-200 bg-red-50/80 text-red-800 text-xs">
                    <AlertDescription>{state.message}</AlertDescription>
                </Alert>
            )}

            <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-neutral-700">Call outcome</Label>
                    <Select value={outcome} onValueChange={setOutcome}>
                        <SelectTrigger className="h-10 rounded-xl border-[#D8D5CD] bg-white text-xs w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {CALL_OUTCOMES.map((o) => (
                                <SelectItem key={o} value={o}>
                                    {OUTCOME_LABEL[o]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <input type="hidden" name="outcome" value={outcome} />
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-neutral-700">Move lead to stage</Label>
                    <Select value={stageId} onValueChange={setStageId}>
                        <SelectTrigger className="h-10 rounded-xl border-[#D8D5CD] bg-white text-xs w-full">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {stages.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                    <span className="flex items-center gap-1.5">
                                        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                                        {s.name}
                                    </span>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <input type="hidden" name="stageId" value={stageId} />
                </div>
            </div>

            <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-neutral-700">Next follow-up date (optional)</Label>
                <FollowUpPicker name="nextFollowUpAt" />
            </div>

            <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-xs font-semibold text-neutral-700">
                    Notes
                </Label>
                <Textarea
                    id="notes"
                    name="notes"
                    placeholder="What did they say? What matters for the next call?"
                    className="min-h-24 rounded-xl border-[#D8D5CD] bg-white text-xs text-neutral-900"
                />
            </div>

            <Button
                type="submit"
                disabled={pending}
                className="w-full h-10 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-semibold"
            >
                {pending ? (
                    <span className="flex items-center gap-2">
                        <Loader2 className="size-4 animate-spin" /> Saving...
                    </span>
                ) : (
                    <span className="flex items-center gap-2">
                        <PhoneCall className="size-3.5" /> Log call
                    </span>
                )}
            </Button>
        </form>
    )
}
