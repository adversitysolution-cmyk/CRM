"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CalendarRange, Loader2, Plus } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useSetupPrompt } from "@/components/setup/setup-prompt"
import { createPlan } from "@/actions/follow-up-plans"
import { templatesFor, type PlanPurpose } from "@/lib/journeys/plan-templates"
import { planSchedule } from "@/lib/journeys/plan-schedule"
import { buildPlanGraph } from "@/lib/journeys/plan-templates"

/** Pick a ready-made plan (or start blank), name it, and go to its steps. Nothing is sent until the owner has chosen the WhatsApp templates and launched it. */
export function NewPlanDialog({ label = "New plan", purpose = "FOLLOW_UP" }: { label?: string; purpose?: PlanPurpose }) {
  const templates = templatesFor(purpose)
  const nurture = purpose === "NURTURE"
  const afterSales = purpose === "AFTER_SALES"
  const [open, setOpen] = React.useState(false)
  const [key, setKey] = React.useState<string>(purpose === "NURTURE" ? "nurture-90" : purpose === "AFTER_SALES" ? "care-180" : "standard-14")
  const [name, setName] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()
  const { prompt, dialog: setupDialog } = useSetupPrompt()
  const chosen = templates.find((template) => template.key === key)

  function submit() {
    startTransition(async () => {
      const result = await createPlan({ templateKey: key, purpose, name: name.trim() || chosen?.name || (nurture ? "My nurture plan" : afterSales ? "My after-sales plan" : "My follow-up plan") })
      if (result.ok && result.data) {
        setOpen(false)
        toast.success("Plan created. Choose the WhatsApp templates, then launch it.")
        router.push(`/dashboard/journeys/${result.data.id}`)
      } else if (!result.ok && result.setup) prompt(result.setup)
      else toast.error(result.ok ? "Could not create the plan" : (result.message ?? "Could not create the plan"))
    })
  }

  return (
    <>
      {setupDialog}
      <Button onClick={() => setOpen(true)} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"><Plus className="mr-1.5 size-4" />{label}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-[#DCE3F5] bg-[#FFFFFF] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl text-foreground">{nurture ? "New nurture plan" : afterSales ? "New after-sales plan" : "New follow-up plan"}</DialogTitle>
            <DialogDescription>{afterSales ? "Looks after a customer once they have bought. It starts by itself when a sale is recorded or a lead reaches a won stage, and you can change any step afterwards." : nurture ? "Slow, helpful contact for people who did not buy. It starts by itself when a follow-up plan ends without a purchase, and you can change any step afterwards." : "Start from a ready-made plan. You can add, remove and move any step afterwards, so the length is up to you."}</DialogDescription>
          </DialogHeader>
          <div className={`grid gap-3 ${templates.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
            {templates.map((template) => {
              const schedule = planSchedule(buildPlanGraph(template))
              return (
                <button key={template.key} type="button" onClick={() => setKey(template.key)} className={`rounded-2xl border p-4 text-left transition-colors ${key === template.key ? "border-brand bg-[#ECF1FF]" : "border-[#DCE3F5] bg-white hover:border-[#B3C0E6]"}`}>
                  <p className="text-2xl font-extrabold text-foreground">{template.days}<span className="ml-1 text-xs font-semibold text-neutral-500">days</span></p>
                  <p className="mt-1 text-xs font-bold text-foreground">{template.name}</p>
                  <p className="mt-1.5 text-[11px] leading-snug text-neutral-600">{template.suits}</p>
                  <p className="mt-2 text-[10px] text-neutral-500">{schedule.steps.length} steps</p>
                </button>
              )
            })}
          </div>
          <button type="button" onClick={() => setKey("blank")} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold ${key === "blank" ? "border-brand bg-[#ECF1FF]" : "border-[#DCE3F5] bg-white hover:border-[#B3C0E6]"}`}><CalendarRange className="size-4" /> Start blank and build my own</button>
          {chosen && (
            <div className="rounded-2xl bg-[#F5F8FF] p-4">
              <p className="text-xs text-neutral-700">{chosen.blurb}</p>
              <ol className="mt-3 space-y-1.5">
                {[...chosen.beats].sort((x, y) => x.day - y.day).map((beat, index) => (
                  <li key={index} className="flex items-start gap-3 text-[11px]">
                    <span className="w-14 shrink-0 pt-0.5 font-bold text-foreground">Day {beat.day}</span>
                    {beat.kind === "reactive" ? (
                      <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-neutral-700">Opened a link we sent? <span className="text-emerald-700">Call now</span> · otherwise <span className="text-neutral-600">{beat.quiet.label.toLowerCase()} on WhatsApp</span></span>
                    ) : beat.kind === "whatsapp" ? (
                      <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-neutral-700">WhatsApp: {beat.label.toLowerCase()}</span>
                    ) : beat.kind === "call" ? (
                      <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-neutral-700">Call: {beat.note.charAt(0).toLowerCase() + beat.note.slice(1)}</span>
                    ) : beat.kind === "finish" ? (
                      <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-neutral-700">The plan ends. The lead stays on your list</span>
                    ) : (
                      <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-neutral-700">Hand the lead to the owner</span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="space-y-2">
            <label htmlFor="plan-name" className="text-xs font-semibold text-neutral-700">Name</label>
            <Input id="plan-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder={chosen?.name ?? "My follow-up plan"} className="h-10 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl text-xs font-semibold">Cancel</Button>
            <Button type="button" disabled={pending} onClick={submit} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Create and edit steps"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
