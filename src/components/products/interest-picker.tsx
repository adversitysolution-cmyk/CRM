"use client"

import * as React from "react"
import { Package, Search, X } from "lucide-react"
import type { InterestChoice } from "@/lib/interest"
import type { PickerProduct } from "@/lib/queries/interests"
import { Input } from "@/components/ui/input"

/** Chooses products a customer asked about, and optionally which versions. No versions chosen means any version. */
export function InterestPicker({ products, value, onChange }: { products: PickerProduct[]; value: InterestChoice[]; onChange: (next: InterestChoice[]) => void }) {
  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const chosen = new Set(value.map((choice) => choice.productId))
  const byId = new Map(products.map((product) => [product.id, product]))
  const matches = products.filter((product) => !chosen.has(product.id) && product.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)

  function toggleVersion(choice: InterestChoice, versionId: string) {
    const has = choice.variantIds.includes(versionId)
    const variantIds = has ? choice.variantIds.filter((id) => id !== versionId) : [...choice.variantIds, versionId]
    onChange(value.map((item) => (item.productId === choice.productId ? { ...item, variantIds } : item)))
  }

  return (
    <div className="space-y-3">
      {value.map((choice) => {
        const product = byId.get(choice.productId)
        if (!product) return null
        return (
          <div key={choice.productId} className="space-y-2 rounded-xl border border-[#E5EBFA] bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><Package className="size-4 text-neutral-400" /> {product.name}</p>
              <button type="button" onClick={() => onChange(value.filter((item) => item.productId !== choice.productId))} aria-label={`Remove ${product.name}`} className="text-neutral-400 hover:text-red-600"><X className="size-4" /></button>
            </div>
            {product.versions.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-neutral-500">Which version?</span>
                <button type="button" aria-pressed={choice.variantIds.length === 0} onClick={() => onChange(value.map((item) => (item.productId === choice.productId ? { ...item, variantIds: [] } : item)))} className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${choice.variantIds.length === 0 ? "border-brand bg-brand text-white" : "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}>Any</button>
                {product.versions.map((version) => {
                  const on = choice.variantIds.includes(version.id)
                  return (
                    <button key={version.id} type="button" aria-pressed={on} onClick={() => toggleVersion(choice, version.id)} className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${on ? "border-brand bg-brand text-white" : "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#ECF1FF]"}`}>{version.label || "Standard"}</button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-neutral-400" />
        <Input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={products.length ? "Search your products…" : "No products yet"}
          disabled={products.length === 0}
          aria-label="Search products to add"
          className="h-10 rounded-xl border-[#C7D1EE] bg-white pl-9 text-sm"
        />
        {open && matches.length > 0 && (
          <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-[#DCE3F5] bg-white p-1 shadow-md">
            {matches.map((product) => (
              <li key={product.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange([...value, { productId: product.id, variantIds: [] }]); setQuery(""); setOpen(false) }} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-[#F1F5FF]">
                  <span className="font-semibold text-foreground">{product.name}</span>
                  <span className="text-neutral-400">{product.versions.length} version{product.versions.length === 1 ? "" : "s"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
