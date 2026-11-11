"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Loader2, Search, XCircle } from "lucide-react"
import { toast } from "sonner"
import { checkCode, markCodeUsed, markSharedCodeUsed, type CheckedCode } from "@/actions/offers"
import { searchCustomers } from "@/actions/sales"
import { formatInZone } from "@/lib/timezone"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Customer = { id: string; name: string; contact: string }

/** For the counter: type or paste a code, see at once whether it is good, and mark it used. Works for personal and shared codes. */
export function CodeChecker({ timezone }: { timezone: string }) {
  const router = useRouter()
  const [code, setCode] = React.useState("")
  const [found, setFound] = React.useState<CheckedCode | null>(null)
  const [message, setMessage] = React.useState<string | null>(null)
  const [note, setNote] = React.useState("")
  const [done, setDone] = React.useState<{ usedCount: number | null } | null>(null)
  const [query, setQuery] = React.useState("")
  const [results, setResults] = React.useState<Customer[]>([])
  const [customer, setCustomer] = React.useState<Customer | null>(null)
  const [pending, startTransition] = React.useTransition()

  React.useEffect(() => {
    if (found?.kind !== "shared" || customer || query.trim().length < 2) return setResults([])
    const timer = setTimeout(async () => {
      const response = await searchCustomers(query)
      if (response.ok && response.data) setResults(response.data)
    }, 250)
    return () => clearTimeout(timer)
  }, [query, found, customer])

  function look(event: React.FormEvent) {
    event.preventDefault()
    setFound(null)
    setMessage(null)
    setDone(null)
    setNote("")
    setCustomer(null)
    setQuery("")
    startTransition(async () => {
      const result = await checkCode(code)
      if (!result.ok || !result.data) {
        setMessage(result.ok ? "Could not check this code" : (result.message ?? "Could not check this code"))
        return
      }
      setFound(result.data)
    })
  }

  function markUsed() {
    if (!found) return
    startTransition(async () => {
      const result = found.kind === "shared" ? await markSharedCodeUsed(found.targetId, customer?.id ?? null, note) : await markCodeUsed(found.targetId, note)
      if (!result.ok) {
        toast.error(result.message ?? "Could not mark it used")
        const again = await checkCode(found.code)
        if (again.ok && again.data) setFound(again.data)
        return
      }
      setDone({ usedCount: found.kind === "shared" && result.data && "usedCount" in result.data ? result.data.usedCount : null })
      toast.success("Marked as used")
      router.refresh()
    })
  }

  const good = found?.canRedeem && !done
  return (
    <div className="space-y-4">
      <form onSubmit={look} className="flex flex-col gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="code-input" className="text-xs font-semibold text-neutral-700">The customer&apos;s code</Label>
          <Input id="code-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="K7QM-4TX9 or LAUNCH25" autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} className="h-12 rounded-xl border-[#C7D1EE] bg-white font-mono text-lg tracking-widest" />
        </div>
        <Button type="submit" disabled={pending || !code.trim()} className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-700">{pending && !found ? <Loader2 className="size-4 animate-spin" /> : "Check"}</Button>
      </form>

      {message && <p className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800"><XCircle className="mt-0.5 size-5 shrink-0" /> {message}</p>}

      {found && (
        <div className={`space-y-4 rounded-2xl border p-5 ${done ? "border-emerald-200 bg-emerald-50" : good ? "border-emerald-200 bg-white" : "border-red-200 bg-white"}`}>
          <p className={`flex items-center gap-2 text-lg font-extrabold ${done || good ? "text-emerald-700" : "text-red-700"}`}>
            {done || good ? <CheckCircle2 className="size-6" /> : <XCircle className="size-6" />}
            {done ? (done.usedCount !== null ? `Recorded. Used ${done.usedCount} ${done.usedCount === 1 ? "time" : "times"} so far.` : "Used. Nothing more to do.") : found.title}
          </p>
          {!done && <p className="text-sm text-neutral-700">{found.detail}{found.usedAt ? ` (${formatInZone(new Date(found.usedAt), timezone)})` : ""}</p>}
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Code</dt><dd className="font-mono font-semibold tracking-wider">{found.code}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{found.kind === "shared" ? "Type" : "Given to"}</dt><dd className="font-semibold">{found.kind === "shared" ? `Shared code${found.usedCount !== null ? `, used ${found.usedCount} ${found.usedCount === 1 ? "time" : "times"} so far` : ""}` : found.person}</dd></div>
            <div className="sm:col-span-2"><dt className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">They get</dt><dd className="font-semibold">{found.benefit}</dd><dd className="text-[11px] text-neutral-500">{found.offerName}</dd></div>
            {found.terms && <div className="sm:col-span-2"><dt className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">Terms</dt><dd className="whitespace-pre-line text-xs text-neutral-600">{found.terms}</dd></div>}
          </dl>
          {good && (
            <div className="space-y-3 border-t border-[#E5EBFA] pt-4">
              {found.kind === "shared" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-neutral-700">Which customer? (optional)</Label>
                  {customer ? (
                    <div className="flex items-center justify-between rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs"><span><span className="font-semibold">{customer.name}</span><span className="block text-[11px] text-neutral-400">{customer.contact}</span></span><button type="button" onClick={() => setCustomer(null)} className="text-[11px] font-semibold text-brand hover:underline">Change</button></div>
                  ) : (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-3 size-4 text-neutral-400" />
                      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a customer in LeadHub" aria-label="Search customers" className="h-10 rounded-xl border-[#C7D1EE] bg-white pl-9 text-sm" />
                      {results.length > 0 && (
                        <ul className="absolute z-30 mt-1 max-h-52 w-full overflow-auto rounded-xl border border-[#DCE3F5] bg-white p-1 shadow-md">
                          {results.map((item) => <li key={item.id}><button type="button" onClick={() => { setCustomer(item); setResults([]) }} className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-[#F1F5FF]"><span className="font-semibold">{item.name}</span><span className="block text-[11px] text-neutral-400">{item.contact}</span></button></li>)}
                        </ul>
                      )}
                    </div>
                  )}
                  <p className="text-[11px] text-neutral-500">{found.oncePerCustomer ? "If you choose a customer, they can use this offer only once. Without one, there is nothing to check against." : "Choosing a customer records who used it."}</p>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="use-note" className="text-xs font-semibold text-neutral-700">Note (optional)</Label>
                <Input id="use-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="For example: used on invoice 1042" className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
              </div>
              <Button type="button" onClick={markUsed} disabled={pending} className="rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700">{pending ? <Loader2 className="size-4 animate-spin" /> : found.kind === "shared" ? "Record one use" : "Mark as used"}</Button>
              <p className="text-[11px] text-neutral-500">{found.kind === "shared" ? "Press this each time someone uses the offer." : "Only press this when they are getting the offer now. After this the code cannot be used again."}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
