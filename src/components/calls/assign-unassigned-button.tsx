"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { assignUnassignedLeads } from "@/actions/calls"
import { UserPlus, Loader2 } from "lucide-react"

export function AssignUnassignedButton({ count }: { count: number }) {
  const [pending, startTransition] = React.useTransition()
  const router = useRouter()

  if (count === 0) return null

  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() => {
        startTransition(async () => {
          const result = await assignUnassignedLeads()
          if (result.ok) {
            toast.success(`Assigned ${result.data?.assigned ?? 0} lead(s) to your telecallers`)
            router.refresh()
          } else {
            toast.error(result.message ?? "Couldn't assign leads")
          }
        })
      }}
      className="h-10 rounded-xl border-[#D8D5CD] bg-white text-xs font-semibold hover:bg-[#F4F1EB]"
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <UserPlus className="size-3.5" />}
      Assign {count} unassigned lead{count === 1 ? "" : "s"}
    </Button>
  )
}
