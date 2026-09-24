"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { setCallbackRequestStatus } from "@/actions/callback-requests"
import { UserPlus, PhoneCall, X, Loader2 } from "lucide-react"

export function CallbackRequestActions({
  id,
  status,
  name,
  email,
  companyName,
}: {
  id: string
  status: "NEW" | "CONTACTED" | "CONVERTED" | "DECLINED"
  name: string
  email: string
  companyName: string | null
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()

  function updateStatus(next: "CONTACTED" | "DECLINED") {
    startTransition(async () => {
      const result = await setCallbackRequestStatus(id, next)
      if (result.ok) router.refresh()
      else toast.error(result.message ?? "Couldn't update this request")
    })
  }

  if (status === "CONVERTED" || status === "DECLINED") return null

  const createClientHref = `/admin/clients/new?requestId=${encodeURIComponent(id)}&name=${encodeURIComponent(name)}&email=${encodeURIComponent(email)}${companyName ? `&company=${encodeURIComponent(companyName)}` : ""}`

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {status === "NEW" && (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => updateStatus("CONTACTED")}
          className="h-8 rounded-lg border-[#D8D5CD] bg-white text-[11px] font-semibold text-neutral-700 hover:bg-[#F4F1EA]"
        >
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <PhoneCall className="size-3.5 mr-1" />}
          Mark contacted
        </Button>
      )}
      <Button asChild size="sm" className="h-8 rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 text-[11px] font-semibold">
        <Link href={createClientHref}>
          <UserPlus className="size-3.5 mr-1" />
          Create client
        </Link>
      </Button>
      <Button
        size="icon"
        variant="ghost"
        disabled={pending}
        onClick={() => updateStatus("DECLINED")}
        className="size-8 rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-600"
      >
        <X className="size-3.5" />
      </Button>
    </div>
  )
}
