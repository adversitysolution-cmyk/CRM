import Link from "next/link"
import { ArrowRight, CheckCircle2, Circle, Lock, MinusCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { SetupItem, SetupStatus } from "@/lib/setup-rules"

function Icon({ item, waiting }: { item: SetupItem; waiting: boolean }) {
  if (item.state === "done") return <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
  if (item.state === "unavailable") return <MinusCircle className="size-5 shrink-0 text-neutral-300" />
  if (item.state === "blocked") return <Lock className="size-5 shrink-0 text-amber-600" />
  return <Circle className={`size-5 shrink-0 ${waiting ? "text-neutral-300" : "text-brand"}`} />
}

/** The owner's setup list: what is done, what to do next, and what is waiting on something else. Compact on the overview, complete on its own page. */
export function GetStarted({ status, compact = false }: { status: SetupStatus; compact?: boolean }) {
  const done = new Set(status.items.filter((item) => item.state === "done" || item.state === "unavailable").map((item) => item.key))
  const items = compact ? status.items.filter((item) => item.state !== "unavailable").slice(0, 9) : status.items
  return (
    <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">{status.complete ? "Your workspace is set up" : "Get started"}</h2>
          <p className="mt-0.5 text-xs text-neutral-600">{status.complete ? "Everything on the list is done." : `${status.done} of ${status.total} done. Follow the list from the top; each step opens the right page.`}</p>
        </div>
        {!status.complete && status.next && <Button asChild className="h-9 rounded-xl bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-700"><Link href={status.next.href}>{status.next.action}<ArrowRight className="ml-1.5 size-3.5" /></Link></Button>}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#E5EBFA]" role="progressbar" aria-valuenow={status.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${status.percent}%` }} /></div>
      <ol className="mt-4 divide-y divide-[#EEF2FC]">
        {items.map((item) => {
          const waiting = !!item.waitingFor && !done.has(item.waitingFor) && item.state !== "done"
          const isNext = status.next?.key === item.key
          return (
            <li key={item.key} className={`flex items-start gap-3 py-3 ${item.state === "unavailable" ? "opacity-60" : ""}`}>
              <Icon item={item} waiting={waiting} />
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${item.state === "done" ? "text-neutral-500 line-through decoration-neutral-300" : "text-foreground"}`}>{item.title}</p>
                {item.state !== "done" && <p className="mt-0.5 text-xs text-neutral-600">{item.note ?? (waiting ? `Do "${status.items.find((candidate) => candidate.key === item.waitingFor)?.title ?? "the step before"}" first.` : item.description)}</p>}
              </div>
              {item.state !== "done" && item.state !== "unavailable" && !waiting && item.state !== "blocked" && <Button asChild variant={isNext ? "default" : "outline"} className={`h-8 shrink-0 rounded-lg px-3 text-[11px] font-semibold ${isNext ? "bg-brand text-white hover:bg-brand-700" : ""}`}><Link href={item.href}>{item.action}</Link></Button>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
