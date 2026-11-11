"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { archivePlan, moveClientsToLatest, savePlan } from "@/actions/plans"
import { FEATURE_CATALOGUE, LIMIT_CATALOGUE, describeChange, featureLabel, formatLimit, limitLabel, type Limits } from "@/lib/entitlements"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type Initial = { priceMonthly: number | null; features: string[]; limits: Limits }

export function PlanEditor({
  plan,
  initial,
  clients,
  history,
}: {
  plan: { id: string; name: string; description: string; isCustom: boolean; version: number }
  initial: Initial
  clients: { id: string; name: string; version: number }[]
  history: { version: number; createdAt: string; by: string | null; note: string | null; clients: number }[]
}) {
  const router = useRouter()
  const [name, setName] = React.useState(plan.name)
  const [description, setDescription] = React.useState(plan.description)
  const [price, setPrice] = React.useState(initial.priceMonthly === null ? "" : String(initial.priceMonthly))
  const [features, setFeatures] = React.useState<string[]>(initial.features)
  const [limits, setLimits] = React.useState<Record<string, string>>(
    Object.fromEntries(LIMIT_CATALOGUE.map((limit) => [limit.key, initial.limits[limit.key] === undefined || initial.limits[limit.key] === null ? "" : String(initial.limits[limit.key])])),
  )
  const [note, setNote] = React.useState("")
  const [confirming, setConfirming] = React.useState(false)
  const [apply, setApply] = React.useState<"existing" | "new">("existing")
  const [pending, startTransition] = React.useTransition()

  const parsedLimits: Limits = React.useMemo(() => {
    const out: Limits = {}
    for (const limit of LIMIT_CATALOGUE) {
      const raw = limits[limit.key]?.trim()
      out[limit.key] = raw === "" || raw === undefined ? null : Math.max(0, Math.floor(Number(raw)) || 0)
    }
    return out
  }, [limits])
  const parsedPrice = price.trim() === "" ? null : Number(price)
  const change = describeChange(initial, { features, limits: parsedLimits, priceMonthly: parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null })
  const renamed = name.trim() !== plan.name || description.trim() !== plan.description
  const dirty = !change.nothing || renamed
  const onLatest = clients.filter((client) => client.version === plan.version).length
  const onOlder = clients.length - onLatest

  function toggleFeature(key: string, on: boolean) {
    setFeatures((current) => (on ? [...new Set([...current, key])] : current.filter((item) => item !== key)))
  }

  function submit() {
    startTransition(async () => {
      const result = await savePlan(plan.id, { name, description, priceMonthly: price, features, limits: Object.fromEntries(LIMIT_CATALOGUE.map((limit) => [limit.key, limits[limit.key]])), note }, apply === "existing")
      if (!result.ok) return void toast.error(result.message ?? "Could not save the plan")
      toast.success(result.data && result.data.moved > 0 ? `Saved as version ${result.data.version}. ${result.data.moved} client${result.data.moved === 1 ? "" : "s"} moved to it` : `Saved as version ${result.data?.version}`)
      setConfirming(false)
      setNote("")
      router.refresh()
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{plan.name}</h1>
            {plan.isCustom && <span className="rounded-md border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">Custom</span>}
            <span className="rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">Version {plan.version}</span>
          </div>
          <p className="mt-1 text-xs text-neutral-600">{clients.length} client{clients.length === 1 ? "" : "s"} on this plan{onOlder > 0 ? `, ${onOlder} on an older version` : ""}.</p>
        </div>
        <Button onClick={() => { setApply(clients.length > 0 ? "existing" : "new"); setConfirming(true) }} disabled={!dirty || pending} className="h-10 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-700">Review and save</Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
            <h2 className="text-sm font-bold">Details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="plan-name" className="text-xs font-semibold">Name</Label>
                <Input id="plan-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} className="h-10 rounded-xl border-[#C7D1EE]" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="plan-price" className="text-xs font-semibold">List price a month (₹)</Label>
                <Input id="plan-price" value={price} onChange={(event) => setPrice(event.target.value)} inputMode="decimal" placeholder="Not set" className="h-10 rounded-xl border-[#C7D1EE]" />
                <p className="text-[11px] text-neutral-500">A price change reaches existing clients only when you issue their next renewal. It never changes a bill that already exists.</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="plan-description" className="text-xs font-semibold">Short description <span className="font-normal text-neutral-400">(optional)</span></Label>
              <Input id="plan-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={200} className="h-10 rounded-xl border-[#C7D1EE]" />
            </div>
          </section>

          {(["Lead actions", "WhatsApp"] as const).map((group) => (
            <section key={group} className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
              <h2 className="text-sm font-bold">{group === "Lead actions" ? "Features: lead actions" : "Features: WhatsApp"}</h2>
              <ul className="mt-3 divide-y divide-[#EEF2FB]">
                {FEATURE_CATALOGUE.filter((feature) => feature.group === group).map((feature) => (
                  <li key={feature.key} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">{feature.label}</p>
                      <p className="text-[11px] text-neutral-500">{feature.description}</p>
                    </div>
                    <Switch checked={features.includes(feature.key)} onCheckedChange={(value) => toggleFeature(feature.key, value)} aria-label={feature.label} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
            <h2 className="text-sm font-bold">Limits</h2>
            <p className="mt-1 text-[11px] text-neutral-500">Leave a box empty for no limit. A client who reaches a limit is stopped from adding more; nothing they already have is removed.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {LIMIT_CATALOGUE.map((limit) => (
                <div key={limit.key} className="space-y-1.5">
                  <Label htmlFor={`limit-${limit.key}`} className="text-xs font-semibold">{limit.label}</Label>
                  <Input id={`limit-${limit.key}`} value={limits[limit.key]} onChange={(event) => setLimits((current) => ({ ...current, [limit.key]: event.target.value.replace(/[^0-9]/g, "") }))} inputMode="numeric" placeholder="No limit" className="h-10 rounded-xl border-[#C7D1EE]" />
                  <p className="text-[11px] text-neutral-500">{limit.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
            <h2 className="text-sm font-bold">Clients on this plan</h2>
            {clients.length === 0 ? <p className="mt-2 text-xs text-neutral-500">None yet.</p> : (
              <ul className="mt-3 max-h-72 space-y-1.5 overflow-auto">
                {clients.map((client) => (
                  <li key={client.id} className="flex items-center justify-between gap-2 text-xs">
                    <Link href={`/admin/clients/${client.id}`} className="min-w-0 truncate font-semibold text-neutral-800 hover:underline">{client.name}</Link>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${client.version === plan.version ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>v{client.version || "?"}</span>
                  </li>
                ))}
              </ul>
            )}
            {onOlder > 0 && (
              <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => { const result = await moveClientsToLatest(plan.id); if (result.ok) { toast.success(`${result.data?.moved ?? 0} clients moved to version ${plan.version}`); router.refresh() } else toast.error(result.message ?? "Could not move clients") })} className="mt-3 w-full rounded-xl text-xs">Move all {onOlder} to version {plan.version}</Button>
            )}
          </section>
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
            <h2 className="text-sm font-bold">Version history</h2>
            <ul className="mt-3 space-y-2.5">
              {history.map((entry) => (
                <li key={entry.version} className="text-xs">
                  <p className="font-semibold text-foreground">Version {entry.version} <span className="font-normal text-neutral-500">· {entry.clients} client{entry.clients === 1 ? "" : "s"}</span></p>
                  <p className="text-[11px] text-neutral-500">{new Date(entry.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}{entry.by ? ` · ${entry.by}` : ""}{entry.note ? ` · ${entry.note}` : ""}</p>
                </li>
              ))}
            </ul>
          </section>
          {plan.isCustom && clients.length === 0 && (
            <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => { const result = await archivePlan(plan.id); if (result.ok) { toast.success("Plan archived"); router.push("/admin/plans") } else toast.error(result.message ?? "Could not archive") })} className="w-full rounded-xl text-xs text-red-700">Archive this plan</Button>
          )}
        </aside>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-[#DCE3F5] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Save {name.trim() || plan.name}</DialogTitle>
            <DialogDescription>Check what changes, then choose who gets it.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <ul className="space-y-1.5 rounded-xl bg-[#F5F8FF] p-3">
              {renamed && <li>Name or description changed.</li>}
              {change.price && <li>List price: {change.price.from === null ? "not set" : `₹${change.price.from.toLocaleString("en-IN")}`} → {change.price.to === null ? "not set" : `₹${change.price.to.toLocaleString("en-IN")}`} a month.</li>}
              {change.featuresAdded.map((key) => <li key={key} className="text-emerald-700">Adds: {featureLabel(key)}</li>)}
              {change.featuresRemoved.map((key) => <li key={key} className="text-red-700">Removes: {featureLabel(key)}</li>)}
              {change.limitChanges.map((entry) => <li key={entry.key}>{limitLabel(entry.key)}: {formatLimit(entry.from)} → {formatLimit(entry.to)}</li>)}
              {change.nothing && !renamed && <li>No changes.</li>}
            </ul>
            {!change.nothing && (
              <fieldset className="space-y-2">
                <legend className="mb-1 font-semibold">Who gets this change?</legend>
                <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${apply === "existing" ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
                  <input type="radio" name="apply" checked={apply === "existing"} onChange={() => setApply("existing")} className="mt-0.5 accent-[#1212C8]" />
                  <span><span className="font-semibold">Everyone on this plan</span><span className="block text-neutral-500">{clients.length} current client{clients.length === 1 ? "" : "s"} and all new ones, right away.{change.featuresRemoved.length > 0 ? " Clients lose the removed features immediately." : ""}</span></span>
                </label>
                <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${apply === "new" ? "border-brand bg-[#F5F8FF]" : "border-[#E5EBFA]"}`}>
                  <input type="radio" name="apply" checked={apply === "new"} onChange={() => setApply("new")} className="mt-0.5 accent-[#1212C8]" />
                  <span><span className="font-semibold">Only new clients</span><span className="block text-neutral-500">Current clients stay exactly as they are, on the version they have now. You can move them later.</span></span>
                </label>
              </fieldset>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="plan-note" className="font-semibold">Note <span className="font-normal text-neutral-400">(optional, kept in the history)</span></Label>
              <Textarea id="plan-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} className="min-h-16 rounded-xl border-[#C7D1EE]" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={submit} disabled={pending || (change.nothing && !renamed)} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Save plan"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
