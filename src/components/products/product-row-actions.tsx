"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { MoreHorizontal, Pause, Pencil, Play, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { deleteProduct, setProductStatus } from "@/actions/products"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export function ProductRowActions({ id, name, status }: { id: string; name: string; status: "ACTIVE" | "PAUSED" }) {
  const router = useRouter()
  const [confirming, setConfirming] = React.useState(false)

  async function run(action: () => Promise<{ ok: boolean; message?: string }>, done: string) {
    const result = await action()
    if (!result.ok) return toast.error(result.message ?? "Something went wrong")
    toast.success(done)
    router.refresh()
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${name}`}><MoreHorizontal className="size-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild><Link href={`/dashboard/products/${id}`}><Pencil className="size-4" /> Edit</Link></DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void run(() => setProductStatus(id, status === "ACTIVE" ? "PAUSED" : "ACTIVE"), status === "ACTIVE" ? "Paused. No alerts will be sent, and it will not appear when linking customers" : "Product active again")}>
            {status === "ACTIVE" ? <><Pause className="size-4" /> Pause</> : <><Play className="size-4" /> Make active</>}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}><Trash2 className="size-4" /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
            <AlertDialogDescription>It will disappear from your product list. Customers who showed interest keep their history.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void run(() => deleteProduct(id), "Product deleted")}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
