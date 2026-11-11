"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus } from "lucide-react"
import { toast } from "sonner"
import { createCustomPlan } from "@/actions/plans"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export function NewCustomPlanButton({ plans }: { plans: { id: string; name: string }[] }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [from, setFrom] = React.useState(plans[0]?.id ?? "")
  const [pending, startTransition] = React.useTransition()

  function create(event: React.FormEvent) {
    event.preventDefault()
    startTransition(async () => {
      const result = await createCustomPlan(from, name)
      if (!result.ok) return void toast.error(result.message ?? "Could not create the plan")
      toast.success("Custom plan created")
      setOpen(false)
      setName("")
      router.push(`/admin/plans/${result.data?.planId}`)
    })
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"><Plus className="mr-1.5 size-4" /> New custom plan</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl border-[#DCE3F5] bg-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New custom plan</DialogTitle>
            <DialogDescription>A plan for one client or a special deal. It starts as a copy of a plan you pick, then you change what it includes.</DialogDescription>
          </DialogHeader>
          <form onSubmit={create} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="custom-plan-name" className="text-xs font-semibold">Plan name</Label>
              <Input id="custom-plan-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="For example: Acme Traders special" className="h-10 rounded-xl border-[#C7D1EE]" autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="custom-plan-from" className="text-xs font-semibold">Start from</Label>
              <select id="custom-plan-from" value={from} onChange={(event) => setFrom(event.target.value)} className="h-10 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm">
                {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl">Cancel</Button>
              <Button type="submit" disabled={pending || name.trim().length < 2} className="rounded-xl bg-brand text-white hover:bg-brand-700">{pending ? <Loader2 className="size-4 animate-spin" /> : "Create plan"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
