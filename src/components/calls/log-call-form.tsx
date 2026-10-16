"use client"

import * as React from "react"
import { useActionState } from "react"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { FollowUpPicker } from "@/components/calls/follow-up-picker"
import { logCall, type LogCallResult } from "@/actions/calls"
import { CALL_OUTCOMES, OUTCOME_LABEL } from "@/lib/lead-stage"
import { Input } from "@/components/ui/input"
import { defaultFollowUpDays, isUnreached, OUTCOME_HELP, suggestedStageId } from "@/lib/call-outcome"
import { Loader2, PhoneCall } from "lucide-react"

const initialState: LogCallResult = { ok: false }

const LOST_REASONS = [
    { value: "BUDGET", label: "Budget" },
    { value: "TIMING", label: "Bad timing" },
    { value: "COMPETITOR", label: "Went with a competitor" },
    { value: "UNRESPONSIVE", label: "Unresponsive" },
    { value: "NOT_QUALIFIED", label: "Not qualified" },
    { value: "OTHER", label: "Other" },
] as const

export type LogCallStageOption = { id: string; name: string; color: string; isWonStage: boolean; isLostStage: boolean }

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
    const [noFollowUp, setNoFollowUp] = React.useState(false)
    const [lostReason, setLostReason] = React.useState<string>("")
    const [draftRestored, setDraftRestored] = React.useState(false)
    const draftKey = `leadhub:call-draft:${leadId}`

    // Qualification and estimate are separate server actions on this page.
    // Their revalidation can remount this form, so keep the operator's
    // unsaved call choices until the call itself is successfully logged.
    React.useEffect(() => {
        try {
            const saved = window.sessionStorage.getItem(draftKey)
            if (saved) {
                const draft = JSON.parse(saved) as {
                    stageId?: string
                    outcome?: string
                    noFollowUp?: boolean
                    lostReason?: string
                }
                if (draft.stageId && stages.some((stage) => stage.id === draft.stageId)) {
                    setStageId(draft.stageId)
                }
                if (draft.outcome && CALL_OUTCOMES.includes(draft.outcome as (typeof CALL_OUTCOMES)[number])) {
                    setOutcome(draft.outcome)
                }
                setNoFollowUp(Boolean(draft.noFollowUp))
                setLostReason(draft.lostReason ?? "")
            }
        } catch {
            window.sessionStorage.removeItem(draftKey)
        } finally {
            setDraftRestored(true)
        }
    }, [draftKey, stages])

    React.useEffect(() => {
        if (!draftRestored || state.ok) return
        window.sessionStorage.setItem(
            draftKey,
            JSON.stringify({ stageId, outcome, noFollowUp, lostReason }),
        )
    }, [draftKey, draftRestored, stageId, outcome, noFollowUp, lostReason, state.ok])

    React.useEffect(() => {
        if (!state.ok) return
        window.sessionStorage.removeItem(draftKey)
        setStageId(currentStageId ?? stages[0]?.id ?? "")
        setOutcome("CONNECTED")
        setNoFollowUp(false)
        setLostReason("")
    }, [state.ok, currentStageId, draftKey, stages])

    // Choosing an outcome moves the stage box to the sensible stage for it. The person can still change it.
    function chooseOutcome(next: string) {
        setOutcome(next)
        const suggestion = suggestedStageId(next, stages)
        if (suggestion) setStageId(suggestion)
        setNoCorrectNumber(false)
    }
    const [noCorrectNumber, setNoCorrectNumber] = React.useState(false)
    // Nobody was spoken to, so the lead cannot be won; hide won stages for those outcomes.
    const stageChoices = isUnreached(outcome) ? stages.filter((s) => !s.isWonStage) : stages
    // Never leave the box pointing at a stage that is not offered (for example after a refresh changed the list).
    React.useEffect(() => {
        if (stageChoices.length && !stageChoices.some((s) => s.id === stageId)) setStageId(stageChoices[0].id)
    }, [stageChoices, stageId])
    const suggestedId = suggestedStageId(outcome, stages)
    const suggestedName = stages.find((s) => s.id === suggestedId)?.name
    const selectedStage = stages.find((s) => s.id === stageId) ?? null
    const isTerminalStage = selectedStage?.isWonStage || selectedStage?.isLostStage

    return (
        <form
            action={formAction}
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
                    <Select value={outcome} onValueChange={chooseOutcome}>
                        <SelectTrigger className="h-10 rounded-xl border-[#C7D1EE] bg-white text-xs w-full">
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
                    <Select value={stageChoices.some((s) => s.id === stageId) ? stageId : ""} onValueChange={setStageId}>
                        <SelectTrigger className="h-10 rounded-xl border-[#C7D1EE] bg-white text-xs w-full">
                            <SelectValue placeholder="Choose a stage">
                                {selectedStage && stageChoices.some((s) => s.id === stageId) && (
                                    <span className="flex items-center gap-1.5">
                                        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: selectedStage.color }} />
                                        {selectedStage.name}
                                    </span>
                                )}
                            </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                            {stageChoices.map((s) => (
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

            <p className="-mt-1 text-[11px] leading-snug text-neutral-500">
                {OUTCOME_HELP[outcome]}
                {suggestedName && stageId !== suggestedId ? ` Suggested stage: ${suggestedName}.` : ""}
            </p>

            {outcome === "WRONG_NUMBER" && (
                <div className="space-y-2 rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] p-3">
                    <Label htmlFor="correct-phone" className="text-xs font-semibold text-neutral-700">Correct phone number</Label>
                    {noCorrectNumber ? (
                        <p className="text-[11px] text-neutral-600">Write in the notes below why there is no other number (for example, the person could not be traced).</p>
                    ) : (
                        <Input id="correct-phone" name="correctPhone" type="tel" inputMode="tel" placeholder="e.g. 98765 43210" required className="h-10 rounded-xl border-[#C7D1EE] bg-white text-xs" />
                    )}
                    <label className="flex items-center gap-1.5 text-[11px] text-neutral-600">
                        <Checkbox checked={noCorrectNumber} onCheckedChange={(v) => setNoCorrectNumber(v === true)} />
                        I do not have another number
                    </label>
                    <input type="hidden" name="noCorrectNumber" value={noCorrectNumber ? "1" : ""} />
                </div>
            )}

            {selectedStage?.isLostStage && (
                <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-neutral-700">Reason for losing this lead</Label>
                    <Select value={lostReason} onValueChange={setLostReason}>
                        <SelectTrigger className="h-10 rounded-xl border-[#C7D1EE] bg-white text-xs w-full">
                            <SelectValue placeholder="Choose a reason" />
                        </SelectTrigger>
                        <SelectContent>
                            {LOST_REASONS.map((r) => (
                                <SelectItem key={r.value} value={r.value}>
                                    {r.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <input type="hidden" name="lostReason" value={lostReason} />
                    <Textarea
                        name="lostReasonNote"
                        placeholder="Anything else worth noting? (optional)"
                        className="min-h-16 rounded-xl border-[#C7D1EE] bg-white text-xs text-foreground"
                    />
                    <p className="text-[11px] text-neutral-500">
                        This lead automatically re-enters the pipeline for a second attempt after the org&apos;s
                        recycle period.
                    </p>
                </div>
            )}

            {!isTerminalStage && (
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold text-neutral-700">Next follow-up date</Label>
                        <label className="flex items-center gap-1.5 text-[11px] text-neutral-600">
                            <Checkbox checked={noFollowUp} onCheckedChange={(v) => setNoFollowUp(v === true)} />
                            No follow-up needed
                        </label>
                    </div>
                    {noFollowUp ? (
                        <Textarea
                            name="noFollowUpReason"
                            placeholder="Why doesn't this lead need a follow-up right now?"
                            className="min-h-16 rounded-xl border-[#C7D1EE] bg-white text-xs text-foreground"
                            required
                        />
                    ) : (
                        <FollowUpPicker key={outcome} name="nextFollowUpAt" required defaultDays={defaultFollowUpDays(outcome)} />
                    )}
                </div>
            )}

            <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-xs font-semibold text-neutral-700">
                    Notes
                </Label>
                <Textarea
                    id="notes"
                    name="notes"
                    placeholder="What did they say? What matters for the next call?"
                    required={outcome === "WRONG_NUMBER" && noCorrectNumber}
                    className="min-h-24 rounded-xl border-[#C7D1EE] bg-white text-xs text-foreground"
                />
            </div>

            <Button
                type="submit"
                disabled={pending}
                className="w-full h-10 rounded-xl bg-brand text-white hover:bg-brand-700 text-xs font-semibold"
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
