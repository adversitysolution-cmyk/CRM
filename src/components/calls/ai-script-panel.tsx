"use client"

import * as React from "react"
import { generateScriptForLead } from "@/actions/calls"
import { Button } from "@/components/ui/button"
import { Sparkles, Loader2, RefreshCw } from "lucide-react"

export function AiScriptPanel({ leadId, initialScript }: { leadId: string; initialScript: string | null }) {
    const [script, setScript] = React.useState(initialScript)
    const [pending, startTransition] = React.useTransition()
    const [error, setError] = React.useState<string | null>(null)

    function generate() {
        setError(null)
        startTransition(async () => {
            const result = await generateScriptForLead(leadId)
            if (result.ok) {
                setScript(result.data?.script ?? null)
            } else {
                setError(result.message ?? "Couldn't generate a script right now.")
            }
        })
    }

    return (
        <div className="rounded-2xl border border-[#E2DFD8] bg-white p-6 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-neutral-900 flex items-center gap-1.5">
                    <Sparkles className="size-4 text-violet-600" /> AI call script
                </h3>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={generate}
                    disabled={pending}
                    className="h-8 rounded-lg border-[#D8D5CD] bg-white text-[11px] font-semibold hover:bg-[#F4F1EB]"
                >
                    {pending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                        <RefreshCw className="size-3.5" />
                    )}
                    {script ? "Regenerate" : "Generate"}
                </Button>
            </div>

            {error && <p className="text-xs text-red-600 mb-2">{error}</p>}

            {script ? (
                <div className="prose-sm max-w-none text-xs leading-relaxed text-neutral-800 whitespace-pre-wrap rounded-xl border border-[#ECE9E2] bg-[#FAF8F5] p-4">
                    {script}
                </div>
            ) : (
                <p className="text-xs text-neutral-500">
                    Generate a suggested opening, talking points, and objection handling for this specific lead before you call.
                </p>
            )}
        </div>
    )
}
