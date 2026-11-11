"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, RefreshCw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { removeTemplate, syncTemplates } from "@/actions/whatsapp-templates"
import { Button } from "@/components/ui/button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { CATEGORY_HELP, TEMPLATE_LANGUAGES, renderBody, type TemplateContent } from "@/lib/whatsapp/templates"

type Row = { id: string; name: string; language: string; category: string; status: string; reason: string | null; content: TemplateContent; madeHere: boolean; submittedAt: string }

const STATUS: Record<string, { label: string; style: string; help: string }> = {
  APPROVED: { label: "Approved", style: "border-emerald-200 bg-emerald-50 text-emerald-700", help: "Ready to use in chats." },
  PENDING: { label: "In review", style: "border-amber-200 bg-amber-50 text-amber-800", help: "Meta is reviewing it. This usually takes minutes, sometimes up to a day." },
  REJECTED: { label: "Rejected", style: "border-red-200 bg-red-50 text-red-700", help: "Meta did not approve it. Fix what it says and make a new one." },
  PAUSED: { label: "Paused", style: "border-orange-200 bg-orange-50 text-orange-800", help: "Meta paused it because people reported or ignored it. It cannot be sent for now." },
  DISABLED: { label: "Disabled", style: "border-neutral-300 bg-neutral-100 text-neutral-700", help: "Meta switched it off for good." },
}

export function TemplateList({ rows, limitText }: { rows: Row[]; limitText: string }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [removing, setRemoving] = React.useState<Row | null>(null)
  const language = (code: string) => TEMPLATE_LANGUAGES.find((item) => item.code === code)?.label ?? code

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-neutral-500">{limitText}</p>
        <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => {
          const result = await syncTemplates()
          if (!result.ok) return void toast.error(result.message ?? "Could not reach Meta")
          const data = result.data
          toast.success(data && (data.updated || data.added || data.removed) ? `Updated: ${data.added} new, ${data.updated} changed, ${data.removed} removed` : "Already up to date")
          router.refresh()
        })} className="h-9 rounded-xl border-[#C7D1EE] text-xs font-semibold">
          {pending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <RefreshCw className="mr-1.5 size-4" />} Refresh from Meta
        </Button>
      </div>
      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map((row) => {
          const status = STATUS[row.status] ?? STATUS.PENDING
          const preview = renderBody(row.content, Object.fromEntries(row.content.variables.map((variable) => [variable.index, variable.example || `{{${variable.index}}}`])))
          return (
            <li key={row.id} className="flex flex-col rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-bold text-foreground">{row.name}</p>
                  <p className="mt-0.5 text-[11px] text-neutral-500">{language(row.language)} · {CATEGORY_HELP[row.category as keyof typeof CATEGORY_HELP]?.label ?? row.category}{row.madeHere ? "" : " · made in Meta"} · {row.submittedAt}</p>
                </div>
                <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${status.style}`}>{status.label}</span>
              </div>
              <div className="mt-3 flex-1 rounded-xl bg-[#E9EEFB] p-2.5">
                <div className="rounded-xl rounded-bl-md bg-white p-2.5 text-xs">
                  {row.content.header && <p className="mb-1 font-bold">{row.content.header}</p>}
                  <p className="whitespace-pre-wrap break-words">{preview}</p>
                  {row.content.footer && <p className="mt-1 text-[10px] text-neutral-500">{row.content.footer}</p>}
                </div>
                {row.content.buttons.map((button, index) => <div key={index} className="mt-1 rounded-lg bg-white px-2 py-1.5 text-center text-[11px] font-semibold text-sky-600">{button.text}</div>)}
              </div>
              {row.content.unsupported && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900">Cannot be sent from LeadHub yet. {row.content.unsupported}</p>}
              <p className="mt-2 text-[11px] text-neutral-500">{row.reason && (row.status === "REJECTED" || row.status === "PAUSED" || row.status === "DISABLED") ? `Meta says: ${row.reason}` : status.help}</p>
              <div className="mt-2 flex justify-end">
                <Button variant="ghost" size="sm" disabled={pending} onClick={() => setRemoving(row)} className="h-8 rounded-lg px-2.5 text-xs text-red-600 hover:bg-red-50 hover:text-red-700"><Trash2 className="mr-1.5 size-3.5" /> Delete</Button>
              </div>
            </li>
          )
        })}
      </ul>
      <AlertDialog open={!!removing} onOpenChange={(open) => { if (!open) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{removing?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>It is removed from Meta and from here. Your team can no longer send it. Messages already sent stay in the chats. You can make a new one later, though Meta may make you wait before reusing the same name.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const target = removing; if (!target) return; startTransition(async () => { const result = await removeTemplate(target.id); if (!result.ok) toast.error(result.message ?? "Could not delete it"); else { toast.success("Deleted"); router.refresh() } }) }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
