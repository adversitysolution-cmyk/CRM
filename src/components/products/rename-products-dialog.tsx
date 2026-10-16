"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Pencil } from "lucide-react"
import { toast } from "sonner"
import { renameProductLabel } from "@/actions/products"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/** Lets a company call what it sells by its own name: Courses, Properties, Services… */
export function RenameProductsDialog({ singular, plural }: { singular: string; plural: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [values, setValues] = React.useState({ singular, plural })
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const result = await renameProductLabel(values)
      if (!result.ok) {
        setError(result.message ?? "Could not save")
        return
      }
      toast.success("Renamed")
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <>
      <button type="button" onClick={() => { setValues({ singular, plural }); setOpen(true) }} className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 hover:text-brand">
        <Pencil className="size-3" /> Rename
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-foreground">What do you call what you sell?</DialogTitle>
            <DialogDescription className="text-neutral-600">For example Course and Courses, or Property and Properties. It changes the menu and these pages.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rename-singular" className="text-xs font-semibold text-neutral-700">One of them</Label>
              <Input id="rename-singular" value={values.singular} onChange={(e) => setValues({ ...values, singular: e.target.value })} maxLength={30} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rename-plural" className="text-xs font-semibold text-neutral-700">Many of them</Label>
              <Input id="rename-plural" value={values.plural} onChange={(e) => setValues({ ...values, plural: e.target.value })} maxLength={30} className="h-10 rounded-xl border-[#C7D1EE] bg-white text-sm" />
            </div>
            {error && <p className="text-[11px] text-red-600">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl border-[#C7D1EE] bg-white text-xs font-semibold hover:bg-[#ECF1FF]">Cancel</Button>
              <Button type="submit" disabled={pending || !values.singular.trim() || !values.plural.trim()} className="rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Save"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
