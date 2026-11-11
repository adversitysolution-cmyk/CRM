"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { setContactBlocked } from "@/actions/whatsapp-settings"
import { Button } from "@/components/ui/button"

export function BlockContactButton({ phone, blocked }: { phone: string; blocked: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(async () => {
        const result = await setContactBlocked(phone, !blocked)
        if (!result.ok) return void toast.error(result.message ?? "Could not change this number")
        toast.success(blocked ? "Unblocked" : "Blocked. They will no longer create leads or notifications")
        router.refresh()
      })}
      className="h-7 rounded-lg px-2 text-[11px] font-semibold text-neutral-600 hover:text-foreground"
    >
      {blocked ? "Unblock" : "Block"}
    </Button>
  )
}
