"use client"

import { useRouter } from "next/navigation"
import Link from "next/link"
import { MoreHorizontal, Pause, Pencil, Play, Archive } from "lucide-react"
import { toast } from "sonner"
import { setOfferStatus } from "@/actions/offers"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

export function OfferRowActions({ id, name, status }: { id: string; name: string; status: "ACTIVE" | "PAUSED" }) {
  const router = useRouter()
  async function run(next: "ACTIVE" | "PAUSED" | "ARCHIVED", done: string) {
    const result = await setOfferStatus(id, next)
    if (!result.ok) return toast.error(result.message ?? "Something went wrong")
    toast.success(done)
    router.refresh()
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${name}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild><Link href={`/dashboard/offers/${id}`}><Pencil className="size-4" /> Edit</Link></DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run(status === "ACTIVE" ? "PAUSED" : "ACTIVE", status === "ACTIVE" ? "Offer paused" : "Offer active again")}>{status === "ACTIVE" ? <><Pause className="size-4" /> Pause</> : <><Play className="size-4" /> Make active</>}</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => void run("ARCHIVED", "Offer archived")}><Archive className="size-4" /> Archive</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
