"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { saveStockAlertWhatsApp } from "@/actions/whatsapp-settings"
import { ALERT_TOKENS, fillAlertTokens, resolveAlertValues } from "@/lib/stock-alert-whatsapp"
import { renderBody } from "@/lib/whatsapp/templates"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export type AlertTemplateChoice = { id: string; name: string; language: string; category: string; body: string; variables: { index: number; label: string; example: string; source: "FIRST_NAME" | "COMPANY" | "NONE" }[] }
type Setup = { templateId: string; values: Record<string, string> } | null
const SAMPLE = { name: "Asha Kumar", company: "Your company", product: "Lenovo IdeaPad Slim 3", version: "16 GB / 512 GB", price: "₹52,990", oldPrice: "₹58,990", link: "https://…/p/their-link" }

function Block({ title, hint, templates, value, onChange }: { title: string; hint: string; templates: AlertTemplateChoice[]; value: Setup; onChange: (next: Setup) => void }) {
  const template = templates.find((item) => item.id === value?.templateId)
  const preview = template && value ? renderBody({ body: template.body }, resolveAlertValues(template.variables, { templateId: template.id, values: value.values }, SAMPLE)) : null
  return (
    <div className="space-y-3 rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-4">
      <div>
        <p className="text-xs font-bold text-foreground">{title}</p>
        <p className="text-[11px] text-neutral-500">{hint}</p>
      </div>
      <select aria-label={title} value={value?.templateId ?? ""} onChange={(event) => onChange(event.target.value ? { templateId: event.target.value, values: {} } : null)} className="h-9 w-full rounded-lg border border-[#C7D1EE] bg-white px-2 text-xs">
        <option value="">Do not use WhatsApp for this (email only)</option>
        {templates.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.language} · {item.category.toLowerCase()}</option>)}
      </select>
      {template && value && template.variables.map((variable) => (
        <label key={variable.index} className="block text-[11px] font-semibold text-neutral-600">
          {variable.label}
          {variable.source === "NONE"
            ? <Input value={value.values[String(variable.index)] ?? ""} maxLength={200} placeholder={variable.example} onChange={(event) => onChange({ ...value, values: { ...value.values, [String(variable.index)]: event.target.value } })} className="mt-1 h-9 rounded-lg border-[#C7D1EE] bg-white text-xs font-normal" />
            : <span className="mt-1 block rounded-lg bg-white px-2.5 py-2 text-[11px] font-normal text-neutral-600">Filled in automatically ({variable.source === "FIRST_NAME" ? "the person's first name" : "your company name"}).</span>}
        </label>
      ))}
      {template && value && template.variables.some((variable) => variable.source === "NONE") && <p className="text-[11px] text-neutral-500">You can use {ALERT_TOKENS.map((token) => token.token).join(", ")} in the text. They are filled in for each person.</p>}
      {preview && <div className="rounded-xl bg-[#DDE6FF] p-2.5 text-xs"><p className="whitespace-pre-wrap">{fillAlertTokens(preview, SAMPLE)}</p></div>}
      {template?.category === "MARKETING" && <p className="text-[11px] text-amber-800">This is a marketing template: it costs more per message. A utility template, written as an update about something they asked for, is cheaper and a better fit.</p>}
    </div>
  )
}

export function StockAlertWhatsAppForm({ templates, initial }: { templates: AlertTemplateChoice[]; initial: { restock: Setup; priceDrop: Setup } }) {
  const [restock, setRestock] = React.useState<Setup>(initial.restock)
  const [priceDrop, setPriceDrop] = React.useState<Setup>(initial.priceDrop)
  const [pending, startTransition] = React.useTransition()
  const save = () => startTransition(async () => {
    const result = await saveStockAlertWhatsApp({ ...(restock ? { restock } : {}), ...(priceDrop ? { priceDrop } : {}) })
    if (result.ok) toast.success("Saved")
    else toast.error(result.message ?? "Could not save")
  })
  return (
    <div className="space-y-4">
      <Block title="When a product is back in stock" hint="Sent to people who asked about it and can be reached on WhatsApp. Everyone else still gets the email." templates={templates} value={restock} onChange={setRestock} />
      <Block title="When a product gets cheaper" hint="Used for price-drop alerts, which an owner or admin approves before anything is sent." templates={templates} value={priceDrop} onChange={setPriceDrop} />
      <Button type="button" disabled={pending} onClick={save} className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Save"}</Button>
    </div>
  )
}
