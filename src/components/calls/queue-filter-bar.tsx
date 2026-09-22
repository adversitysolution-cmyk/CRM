"use client"

import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { LEAD_STAGES, STAGE_LABEL } from "@/lib/lead-stage"

export function QueueFilterBar({
  telecallers,
  showTelecallerFilter,
}: {
  telecallers: { id: string; name: string }[]
  showTelecallerFilter: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(searchParams.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete("page")
    router.push(`${pathname}?${next.toString()}`)
  }

  const stage = searchParams.get("stage") ?? "all"
  const telecaller = searchParams.get("telecaller") ?? "all"
  const dueOnly = searchParams.get("due") === "1"

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Select value={stage} onValueChange={(v) => setParam("stage", v === "all" ? null : v)}>
        <SelectTrigger className="h-9 w-40 rounded-xl border-[#D8D5CD] bg-white text-xs">
          <SelectValue placeholder="Stage" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All stages</SelectItem>
          {LEAD_STAGES.map((s) => (
            <SelectItem key={s} value={s}>
              {STAGE_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {showTelecallerFilter && (
        <Select value={telecaller} onValueChange={(v) => setParam("telecaller", v === "all" ? null : v)}>
          <SelectTrigger className="h-9 w-48 rounded-xl border-[#D8D5CD] bg-white text-xs">
            <SelectValue placeholder="Telecaller" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All telecallers</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {telecallers.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setParam("due", dueOnly ? null : "1")}
        className={`h-9 rounded-xl text-xs font-medium ${
          dueOnly
            ? "border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-800 hover:text-white"
            : "border-[#D8D5CD] bg-white hover:bg-[#F4F1EB]"
        }`}
      >
        Follow-ups due
      </Button>
    </div>
  )
}
