"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Download, ListPlus, Loader2, QrCode } from "lucide-react"
import { toast } from "sonner"
import { setLeadFormQr, setLeadFormRouting } from "@/actions/lead-forms"
import { newId } from "@/lib/client-id"
import { fieldsFromQuestions } from "@/lib/form-enquiry"
import type { LeadFormField } from "@/lib/lead-form-definition"
import type { FinderQuestion } from "@/lib/product-finder"
import { CopyButton } from "@/components/copy-button"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"

export type RoutingQr = { channelId: string; status: "ACTIVE" | "PAUSED"; link: string; svg: string; png: string; scans: number }
export type RoutingProps = {
  destination: "LEADS" | "INTERESTED"
  productTypeId: string | null
  types: { id: string; name: string }[]
  questionsByType: Record<string, FinderQuestion[]>
  qr: RoutingQr | null
  published: boolean
}

/**
 * Two choices about a form that save by themselves: where the answers go (Leads, or the Interested list for people waiting for a
 * product), and whether the form has a QR code. For the Interested list it can also fill in questions from your products.
 */
export function FormRoutingCard({
  formId,
  routing,
  fields,
  editable,
  onDestination,
  onAddFields,
}: {
  formId: string
  routing: RoutingProps
  fields: LeadFormField[]
  editable: boolean
  onDestination: (destination: "LEADS" | "INTERESTED") => void
  onAddFields: (fields: LeadFormField[]) => void
}) {
  const router = useRouter()
  const [destination, setDestination] = React.useState(routing.destination)
  const [typeId, setTypeId] = React.useState(routing.productTypeId ?? "")
  const [busy, setBusy] = React.useState(false)
  const questions = typeId ? (routing.questionsByType[typeId] ?? []) : []
  const hasConsent = fields.some((field) => field.key === "consent")

  async function saveRouting(nextDestination: "LEADS" | "INTERESTED", nextType: string) {
    const previous = { destination, typeId }
    setDestination(nextDestination)
    setTypeId(nextType)
    onDestination(nextDestination)
    setBusy(true)
    const result = await setLeadFormRouting(formId, { destination: nextDestination, productTypeId: nextDestination === "INTERESTED" && nextType ? nextType : null })
    setBusy(false)
    if (!result.ok) {
      setDestination(previous.destination)
      setTypeId(previous.typeId)
      onDestination(previous.destination)
      toast.error(result.message ?? "Could not save")
      return
    }
    toast.success(nextDestination === "INTERESTED" ? "Answers will go to the Interested list" : "Answers will go to Leads")
  }

  function addProductQuestions() {
    const added = fieldsFromQuestions(questions, newId, fields.map((field) => field.label))
    if (added.length === 0) return toast.message("Your form already asks all of these")
    if (fields.length + added.length > 20) return toast.error("A form can have up to 20 fields. Remove one first")
    onAddFields(added)
    toast.success(`Added ${added.length} question${added.length === 1 ? "" : "s"}. Edit them as you like, then save the form.`)
  }

  function addConsent() {
    if (fields.length >= 20) return toast.error("A form can have up to 20 fields. Remove one first")
    onAddFields([{ id: `consent_${newId()}`, key: "consent", type: "CHECKBOX", label: "Email me about this request, including when it becomes available", placeholder: "", required: true, options: [] }])
  }

  async function toggleQr(enabled: boolean) {
    setBusy(true)
    const result = await setLeadFormQr(formId, enabled)
    setBusy(false)
    if (!result.ok) return toast.error(result.message ?? "Could not change the QR code")
    toast.success(enabled ? "QR code ready" : "QR code paused")
    router.refresh()
  }

  const qrOn = routing.qr?.status === "ACTIVE"

  return (
    <div className="space-y-5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold text-foreground">Where do the answers go?</legend>
        {([["LEADS", "Leads", "People you follow up: calls, pipeline, automations."], ["INTERESTED", "The Interested list", "People waiting for a product. Not leads: no pipeline, never called. Used to tell them when it arrives, and to show buying what to order."]] as const).map(([value, title, hint]) => (
          <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${destination === value ? "border-brand bg-white" : "border-[#E5EBFA] bg-white/60"}`}>
            <input type="radio" name="destination" checked={destination === value} disabled={busy} onChange={() => void saveRouting(value, typeId)} className="mt-1 accent-[#1212C8]" />
            <span><span className="block text-sm font-semibold text-foreground">{title}</span><span className="text-xs leading-5 text-neutral-500">{hint}</span></span>
          </label>
        ))}
        {destination === "INTERESTED" && (
          <div className="space-y-3 rounded-xl bg-white p-3">
            <div className="space-y-1.5">
              <Label htmlFor="form-product-type" className="text-xs font-semibold text-neutral-700">Which kind of product does this form ask about?</Label>
              <select id="form-product-type" value={typeId} disabled={busy} onChange={(event) => void saveRouting("INTERESTED", event.target.value)} className="h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm">
                <option value="">Not tied to a product type</option>
                {routing.types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
              <p className="text-xs leading-5 text-neutral-500">{typeId ? "The form checks your stock for the answers to questions named like your product's options and details (RAM, Chip…), then tells the person at once if you have it." : "Without a type the form just records what people say they want. It cannot check stock."}</p>
            </div>
            {typeId && (
              <Button type="button" variant="outline" disabled={!editable || questions.length === 0} onClick={addProductQuestions} className="rounded-xl text-xs">
                <ListPlus className="mr-1.5 size-3.5" /> Add questions from my products
              </Button>
            )}
            {typeId && questions.length === 0 && <p className="text-xs text-amber-700">This type has no options or details with answers yet. Add them to its products first.</p>}
            {!hasConsent && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                <p className="font-semibold">This form has no “email me” tick.</p>
                <p>Without it nobody can be emailed when the product arrives, though their request is still saved for buying.</p>
                <Button type="button" variant="outline" disabled={!editable} onClick={addConsent} className="mt-2 h-8 rounded-lg border-amber-300 bg-white text-xs">Add the tick</Button>
              </div>
            )}
          </div>
        )}
      </fieldset>

      <div className="space-y-3 border-t border-[#E5EBFA] pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-bold text-foreground"><QrCode className="size-4" /> QR code for this form</p>
            <p className="text-xs leading-5 text-neutral-500">Scanning it opens this form. {routing.published ? "" : "It starts working once the form is published."}</p>
          </div>
          <Button type="button" variant={qrOn ? "outline" : "default"} disabled={busy} onClick={() => void toggleQr(!qrOn)} className={`h-9 shrink-0 rounded-xl text-xs ${qrOn ? "" : "bg-brand text-white hover:bg-brand-700"}`}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : qrOn ? "Pause" : routing.qr ? "Turn on" : "Make a QR code"}
          </Button>
        </div>
        {routing.qr && (
          <div className="flex flex-wrap items-start gap-4 rounded-xl bg-white p-3">
            <div className={`w-32 shrink-0 [&_svg]:h-auto [&_svg]:w-full ${qrOn ? "" : "opacity-40"}`} role="img" aria-label="QR code for this form" dangerouslySetInnerHTML={{ __html: routing.qr.svg }} />
            <div className="min-w-0 flex-1 space-y-2 text-xs">
              <p className="break-all text-neutral-500">{routing.qr.link}</p>
              <div className="flex flex-wrap gap-2">
                <a href={routing.qr.png} download="form-qr.png" className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7D1EE] bg-white px-3 py-1.5 font-semibold hover:bg-[#ECF1FF]"><Download className="size-3.5" /> PNG</a>
                <a href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(routing.qr.svg)}`} download="form-qr.svg" className="inline-flex items-center gap-1.5 rounded-lg border border-[#C7D1EE] bg-white px-3 py-1.5 font-semibold hover:bg-[#ECF1FF]"><Download className="size-3.5" /> SVG</a>
                <CopyButton value={routing.qr.link} label="Copy link" className="rounded-lg border-[#C7D1EE] bg-white text-xs font-semibold" />
              </div>
              <p className="text-neutral-500">{routing.qr.scans} scans so far. <Link href={`/dashboard/qr/${routing.qr.channelId}`} className="font-semibold text-brand hover:underline">See details</Link></p>
            </div>
          </div>
        )}
      </div>
      <p className="text-xs leading-5 text-neutral-500">These choices save by themselves and only affect new submissions. Questions you add are saved with the form.</p>
    </div>
  )
}
