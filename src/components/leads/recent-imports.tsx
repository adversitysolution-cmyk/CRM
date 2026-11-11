"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { undoLeadImport } from "@/actions/lead-import"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

export type ImportRow = { id: string; fileName: string; whenLabel: string; status: "RUNNING" | "DONE" | "UNDONE"; created: number; skipped: number; invalid: number; removed: number }

export function RecentImports({ imports }: { imports: ImportRow[] }) {
  const router = useRouter()
  const [target, setTarget] = React.useState<ImportRow | null>(null)
  const [pending, startTransition] = React.useTransition()

  if (imports.length === 0) return null

  function confirm() {
    if (!target) return
    const id = target.id
    startTransition(async () => {
      const result = await undoLeadImport(id)
      setTarget(null)
      if (!result.ok) {
        toast.error(result.message ?? "Could not undo")
        return
      }
      toast.success(`Removed ${result.data?.removed ?? 0} customers${result.data?.kept ? `. ${result.data.kept} were kept because they have already been worked on` : ""}`)
      router.refresh()
    })
  }

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-bold text-foreground">Recent imports</h2>
      <div className="overflow-x-auto rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="bg-[#F5F8FF] text-[11px] uppercase tracking-wide text-neutral-500">
            <tr><th className="px-4 py-2.5">File</th><th className="px-4 py-2.5">When</th><th className="px-4 py-2.5">Added</th><th className="px-4 py-2.5">Skipped</th><th className="px-4 py-2.5">Problems</th><th className="px-4 py-2.5" /></tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2FB]">
            {imports.map((item) => (
              <tr key={item.id}>
                <td className="max-w-[220px] truncate px-4 py-3 font-semibold text-foreground">{item.fileName}</td>
                <td className="whitespace-nowrap px-4 py-3 text-neutral-500">{item.whenLabel}</td>
                <td className="px-4 py-3 tabular-nums">{item.status === "UNDONE" ? <span className="text-neutral-400">Undone ({item.removed} removed)</span> : item.created}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-600">{item.skipped}</td>
                <td className="px-4 py-3 tabular-nums text-neutral-600">{item.invalid}</td>
                <td className="px-4 py-3 text-right">
                  {item.status !== "UNDONE" && item.created > 0 && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setTarget(item)} className="h-8 rounded-lg border-red-200 bg-white text-[11px] font-semibold text-red-700 hover:bg-red-50">Undo</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AlertDialog open={!!target} onOpenChange={(open) => !open && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Undo this import?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the {target?.created} customers added from {target?.fileName}. Anyone who already has a call, message, meeting, quotation, payment or stage change is kept, so no history is lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirm} disabled={pending}>{pending ? <Loader2 className="size-4 animate-spin" /> : "Undo import"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
