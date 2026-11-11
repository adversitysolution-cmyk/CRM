"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { adminSaveRate } from "@/actions/whatsapp-admin"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const LABEL = { MARKETING: "Marketing", UTILITY: "Utility", AUTHENTICATION: "Authentication" } as const

export function WhatsAppRates({ rates }: { rates: { category: keyof typeof LABEL; price: string }[] }) {
  const router = useRouter()
  const [values, setValues] = React.useState(Object.fromEntries(rates.map((rate) => [rate.category, rate.price])))
  const [pending, startTransition] = React.useTransition()
  return (
    <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
      <h2 className="text-sm font-bold">Meta&apos;s price per message (India, in rupees)</h2>
      <p className="mt-1 text-xs text-neutral-600">Used only to estimate a campaign&apos;s cost before it is sent. Clients pay Meta directly, and Meta changes these prices from time to time, so check them against Meta&apos;s rate card.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {rates.map((rate) => (
          <div key={rate.category} className="space-y-1.5">
            <label htmlFor={`rate-${rate.category}`} className="text-xs font-semibold">{LABEL[rate.category]}</label>
            <div className="flex gap-2">
              <Input id={`rate-${rate.category}`} value={values[rate.category]} onChange={(event) => setValues((all) => ({ ...all, [rate.category]: event.target.value }))} inputMode="decimal" className="h-9 rounded-lg border-[#C7D1EE] text-xs" />
              <Button disabled={pending || values[rate.category] === rate.price} onClick={() => startTransition(async () => { const result = await adminSaveRate(rate.category, values[rate.category]); if (!result.ok) return void toast.error(result.message ?? "Could not save"); toast.success("Saved"); router.refresh() })} className="h-9 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-700">Save</Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
