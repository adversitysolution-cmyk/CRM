"use client"

import * as React from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { Download, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DateRangePicker } from "@/components/date-range-picker"

export function LeadsFilterBar({
  sources,
  pipelines,
  fields = [],
  products = [],
}: {
  sources: { id: string; name: string }[]
  pipelines: { id: string; name: string }[]
  fields?: { key: string; label: string; type: string; options: string[] }[]
  products?: { id: string; name: string }[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [q, setQ] = React.useState(searchParams.get("q") ?? "")
  const detailKey = searchParams.get("cf") ?? ""
  const detail = fields.find((field) => field.key === detailKey)
  const [detailText, setDetailText] = React.useState(searchParams.get("cfv") ?? "")

  function updateParams(updates: Record<string, string | undefined>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value)
      else params.delete(key)
    }
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }

  function handleApply(e: React.FormEvent) {
    e.preventDefault()
    updateParams({ q: q || undefined })
  }

  function handleReset() {
    setQ("")
    router.push(pathname)
  }

  const exportHref = `/dashboard/leads/export?${searchParams.toString()}`

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      {/* The slot keeps its place in the row; the field grows over its neighbours while you type, then shrinks back. */}
      <div className="relative h-10 w-full sm:w-44">
        <form onSubmit={handleApply} className="z-20 w-full transition-[width] duration-200 ease-out sm:absolute sm:left-0 sm:top-0 sm:focus-within:w-[min(30rem,calc(100vw-9rem))]">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-neutral-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, phone…"
            aria-label="Search leads"
            className="h-10 rounded-xl border-[#C7D1EE] bg-white pl-9 text-xs text-foreground placeholder:text-neutral-400 focus:border-brand focus:shadow-md focus:ring-1 focus:ring-brand"
          />
        </form>
      </div>

      <Select
        value={searchParams.get("pipeline") ?? "all"}
        onValueChange={(value) => updateParams({ pipeline: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="h-10 w-full sm:w-48 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800 focus:border-brand focus:ring-1 focus:ring-brand">
          <SelectValue placeholder="All pipelines" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">All pipelines</SelectItem>
          <SelectItem value="none" className="text-xs">Not in a pipeline (waiting)</SelectItem>
          {pipelines.map((p) => (
            <SelectItem key={p.id} value={p.id} className="text-xs">
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("source") ?? "all"}
        onValueChange={(value) => updateParams({ source: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="h-10 w-full sm:w-48 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800 focus:border-brand focus:ring-1 focus:ring-brand">
          <SelectValue placeholder="All sources" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">All sources</SelectItem>
          <SelectItem value="manual" className="text-xs">Added manually</SelectItem>
          <SelectItem value="imported" className="text-xs">Imported from a file</SelectItem>
          {sources.map((s) => (
            <SelectItem key={s.id} value={s.id} className="text-xs">
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("health") ?? "all"}
        onValueChange={(value) => updateParams({ health: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="h-10 w-full sm:w-40 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800 focus:border-brand focus:ring-1 focus:ring-brand">
          <SelectValue placeholder="All health" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">All health</SelectItem>
          <SelectItem value="HOT" className="text-xs">Hot</SelectItem>
          <SelectItem value="WARM" className="text-xs">Warm</SelectItem>
          <SelectItem value="COLD" className="text-xs">Cold</SelectItem>
          <SelectItem value="STALE" className="text-xs">Stale</SelectItem>
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("followUp") ?? "all"}
        onValueChange={(value) => updateParams({ followUp: value === "all" ? undefined : value })}
      >
        <SelectTrigger className="h-10 w-full sm:w-44 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800 focus:border-brand focus:ring-1 focus:ring-brand">
          <SelectValue placeholder="All leads" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">All leads</SelectItem>
          <SelectItem value="1" className="text-xs">Needs follow-up</SelectItem>
        </SelectContent>
      </Select>

      <Select
        value={searchParams.get("interest") ?? "all"}
        onValueChange={(value) => updateParams({ interest: value === "all" ? undefined : value })}
      >
        <SelectTrigger aria-label="Filter by how interested" className="h-10 w-full sm:w-44 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800 focus:border-brand focus:ring-1 focus:ring-brand">
          <SelectValue placeholder="Any interest" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
          <SelectItem value="all" className="text-xs">Any interest</SelectItem>
          <SelectItem value="very" className="text-xs">Very interested</SelectItem>
          <SelectItem value="any" className="text-xs">Interested or more</SelectItem>
        </SelectContent>
      </Select>

      {products.length > 0 && (
        <Select value={searchParams.get("product") ?? "all"} onValueChange={(value) => updateParams({ product: value === "all" ? undefined : value })}>
          <SelectTrigger aria-label="Filter by product asked about" className="h-10 w-full sm:w-48 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800 focus:border-brand focus:ring-1 focus:ring-brand">
            <SelectValue placeholder="Any product" />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
            <SelectItem value="all" className="text-xs">Any product asked about</SelectItem>
            {products.map((product) => <SelectItem key={product.id} value={product.id} className="text-xs">{product.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}

      {fields.length > 0 && (
        <>
          <Select
            value={detail ? detail.key : "all"}
            onValueChange={(value) => { setDetailText(""); updateParams({ cf: value === "all" ? undefined : value, cfv: undefined }) }}
          >
            <SelectTrigger aria-label="Filter by extra detail" className="h-10 w-full sm:w-44 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800 focus:border-brand focus:ring-1 focus:ring-brand">
              <SelectValue placeholder="Any detail" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
              <SelectItem value="all" className="text-xs">Any detail</SelectItem>
              {fields.map((field) => <SelectItem key={field.key} value={field.key} className="text-xs">{field.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {detail && (detail.type === "SELECT" || detail.type === "MULTI_SELECT") ? (
            <Select value={searchParams.get("cfv") ?? "all"} onValueChange={(value) => updateParams({ cfv: value === "all" ? undefined : value })}>
              <SelectTrigger aria-label={`${detail.label} value`} className="h-10 w-full sm:w-40 rounded-xl border-[#C7D1EE] bg-white text-xs text-neutral-800">
                <SelectValue placeholder="Any value" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-[#DCE3F5] bg-white shadow-md">
                <SelectItem value="all" className="text-xs">Any value</SelectItem>
                {detail.options.map((option) => <SelectItem key={option} value={option} className="text-xs">{option}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : detail ? (
            <Input
              value={detailText}
              onChange={(e) => setDetailText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") updateParams({ cfv: detailText.trim() || undefined }) }}
              onBlur={() => { if (detailText.trim() !== (searchParams.get("cfv") ?? "")) updateParams({ cfv: detailText.trim() || undefined }) }}
              type={detail.type === "DATE" ? "date" : "text"}
              placeholder={`${detail.label}…`}
              aria-label={`${detail.label} value`}
              className="h-10 w-full sm:w-40 rounded-xl border-[#C7D1EE] bg-white text-xs"
            />
          ) : null}
        </>
      )}

      <DateRangePicker
        from={searchParams.get("from") ?? undefined}
        to={searchParams.get("to") ?? undefined}
        onChange={(from, to) => updateParams({ from, to })}
      />

      <div className="flex gap-2">
        <Button
          type="button"
          onClick={handleApply}
          className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-2xs hover:bg-brand-700 transition-all cursor-pointer"
        >
          Apply
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={handleReset}
          className="h-10 rounded-xl px-3 text-xs text-neutral-600 hover:bg-[#E9EFFF] hover:text-foreground transition-all cursor-pointer"
        >
          <X className="size-3.5 mr-1" />
          Reset
        </Button>
      </div>

      <div className="sm:ml-auto">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="h-10 rounded-xl border-[#C7D1EE] bg-white px-4 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-[#F5F8FF] transition-all cursor-pointer"
            >
              <Download className="size-3.5 mr-1.5 text-neutral-600" />
              Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-xl border-[#DCE3F5] bg-white p-1.5 shadow-md">
            <DropdownMenuItem asChild className="rounded-lg text-xs text-neutral-800 focus:bg-neutral-100">
              <a href={`${exportHref}&format=xlsx`} className="flex items-center gap-2">
                Excel (.xlsx)
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="rounded-lg text-xs text-neutral-800 focus:bg-neutral-100">
              <a href={`${exportHref}&format=csv`} className="flex items-center gap-2">
                CSV (.csv)
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
