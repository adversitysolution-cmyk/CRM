"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2, Package, Pencil } from "lucide-react"
import { toast } from "sonner"
import { saveLeadInterests } from "@/actions/interests"
import type { InterestChoice } from "@/lib/interest"
import type { PickerProduct } from "@/lib/queries/interests"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InterestPicker } from "@/components/products/interest-picker"
import { SoldDialog, type SaleVersion } from "@/components/products/sold-dialog"

export type InterestItem = { productId: string; name: string; versions: string[]; waiting: boolean; since: string; wantedVariantIds: string[]; saleVersions: SaleVersion[] }

/** The products this customer asked about. Owners and admins can change the list. */
export function InterestCard({ leadId, leadName, items, choices, products, canEdit, showProductLinks }: { leadId: string; leadName: string; items: InterestItem[]; choices: InterestChoice[]; products: PickerProduct[]; canEdit: boolean; showProductLinks: boolean }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState(choices)
  const [selling, setSelling] = React.useState<InterestItem | null>(null)
  const [pending, startTransition] = React.useTransition()

  function save() {
    startTransition(async () => {
      const result = await saveLeadInterests(leadId, draft)
      if (!result.ok) {
        toast.error(result.message ?? "Could not save")
        return
      }
      toast.success("Saved")
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-bold text-foreground">Interested in</h3>
        {canEdit && (
          <Button type="button" variant="outline" size="sm" onClick={() => { setDraft(choices); setOpen(true) }} className="h-8 rounded-lg border-[#C7D1EE] bg-white text-[11px] font-semibold hover:bg-[#ECF1FF]"><Pencil className="mr-1 size-3" /> {items.length ? "Edit" : "Add"}</Button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-neutral-500">No products yet.{canEdit ? " Add the ones this customer asked about." : ""}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item.productId} className="flex items-start gap-2.5 text-xs">
              <Package className="mt-0.5 size-4 shrink-0 text-neutral-400" />
              <div className="min-w-0 flex-1">
                {showProductLinks ? <Link href={`/dashboard/products/${item.productId}`} className="font-semibold text-foreground hover:underline">{item.name}</Link> : <span className="font-semibold text-foreground">{item.name}</span>}
                <p className="text-neutral-500">{item.versions.length ? item.versions.join(", ") : "Any version"} · since {item.since}</p>
              </div>
              {canEdit && <button type="button" onClick={() => setSelling(item)} className="shrink-0 rounded-md border border-[#C7D1EE] bg-white px-2 py-0.5 text-[10px] font-semibold text-brand hover:bg-[#ECF1FF]">Sold</button>}
              {item.waiting && <span title="Everything they want is out of stock right now" className="shrink-0 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Waiting</span>}
            </li>
          ))}
        </ul>
      )}

      <SoldDialog
        open={!!selling}
        onOpenChange={(next) => !next && setSelling(null)}
        productName={selling?.name ?? ""}
        versions={selling?.saleVersions ?? []}
        defaultVersionId={selling && selling.wantedVariantIds.length === 1 ? selling.wantedVariantIds[0] : null}
        customer={selling ? { id: leadId, name: leadName, contact: "" } : null}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-[#DCE3F5] bg-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-foreground">What did they ask about?</DialogTitle>
            <DialogDescription className="text-neutral-600">Choose the products. If they want a particular version, pick it; otherwise leave it on Any.</DialogDescription>
          </DialogHeader>
          <InterestPicker products={products} value={draft} onChange={setDraft} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Cancel</Button>
            <Button type="button" onClick={save} disabled={pending} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
