"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, ClipboardPenLine, FileText, MailPlus, UserMinus } from "lucide-react"
import { CreateLeadFormDialog } from "@/components/forms/create-lead-form-dialog"
import { DeleteLeadFormButton } from "@/components/forms/delete-lead-form-button"

type Kind = "LEAD_CAPTURE" | "SIGNUP" | "UNSUBSCRIBE"
export type FormRow = { id: string; name: string; kind: Kind; status: "DRAFT" | "PUBLISHED" | "PAUSED"; sourceId: string; sourceName: string; destination: "LEADS" | "INTERESTED"; hasQr: boolean; updatedLabel: string; count: number; stats: { total: number; today: number; last7: number; last30: number; waiting: number } }

const kindMeta = {
  LEAD_CAPTURE: { label: "Lead capture", icon: ClipboardPenLine },
  SIGNUP: { label: "Email sign-up", icon: MailPlus },
  UNSUBSCRIBE: { label: "Unsubscribe", icon: UserMinus },
} as const

const tabs: { label: string; value: "" | Kind }[] = [
  { label: "All forms", value: "" },
  { label: "Lead capture", value: "LEAD_CAPTURE" },
  { label: "Email sign-up", value: "SIGNUP" },
  { label: "Unsubscribe", value: "UNSUBSCRIBE" },
]

/** The tabs filter the list already in the browser, so switching them is instant and never asks the server. */
export function FormsList({ forms, initialType, types = [] }: { forms: FormRow[]; initialType: "" | Kind; types?: { id: string; name: string }[] }) {
  const [type, setType] = React.useState<"" | Kind>(initialType)
  const visible = type ? forms.filter((form) => form.kind === type) : forms

  function choose(next: "" | Kind) {
    setType(next)
    // Keep the address shareable without a server round trip.
    window.history.replaceState(null, "", next ? `/dashboard/forms?type=${next}` : "/dashboard/forms")
  }

  return (
    <>
      <nav aria-label="Form types" className="flex gap-1 overflow-x-auto rounded-xl bg-[#F3F0EA] p-1">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => choose(tab.value)}
            aria-current={type === tab.value ? "page" : undefined}
            className={`shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${type === tab.value ? "bg-white text-foreground shadow-xs" : "text-neutral-600 hover:text-foreground"}`}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      {visible.length ? (
        <div className="grid gap-3">
          {visible.map((form) => {
            const Icon = kindMeta[form.kind].icon
            return (
              <div key={form.id} className="flex items-center gap-2 rounded-2xl border border-[#DCE3F5] bg-white p-2 shadow-2xs transition-[border-color,box-shadow] hover:border-neutral-400 hover:shadow-sm sm:p-3">
                <Link href={`/dashboard/forms/${form.id}`} className="group flex min-w-0 flex-1 flex-wrap items-center gap-4 rounded-xl p-2 outline-none transition-colors hover:bg-[#F6F8FF] focus-visible:ring-2 focus-visible:ring-neutral-700">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#ECF1FF] text-neutral-800"><Icon className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-foreground group-hover:underline group-hover:underline-offset-2">{form.name}</h2>
                      <span className="rounded-md bg-[#ECF1FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-600">{kindMeta[form.kind].label}</span>
                      <span className="rounded-md border border-[#DCE3F5] px-2 py-0.5 text-[10px] font-semibold text-neutral-600">{form.status === "DRAFT" ? "Draft" : form.status === "PAUSED" ? "Paused" : "Published"}</span>
                      {form.destination === "INTERESTED" && <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Goes to Interested list</span>}
                      {form.hasQr && <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">QR code</span>}
                    </div>
                    <p className="mt-1.5 text-xs text-neutral-500">{form.kind === "UNSUBSCRIBE" ? "Email preference form" : `Source: ${form.sourceName}`} · Updated {form.updatedLabel}</p>
                    {form.kind !== "UNSUBSCRIBE" && form.stats.total > 0 && (
                      <p className="mt-1 text-xs text-neutral-500">{form.stats.total} lead{form.stats.total === 1 ? "" : "s"} in total · {form.stats.today} today · {form.stats.last7} in the last 7 days · {form.stats.last30} in the last 30 days</p>
                    )}
                  </div>
                  <div className="ml-auto flex items-center gap-5">
                    <div className="text-right">
                      <p className="text-lg font-bold tabular-nums text-foreground">{form.count}</p>
                      <p className="text-[11px] text-neutral-500">{form.kind === "LEAD_CAPTURE" ? "submissions" : "confirmed"}</p>
                    </div>
                    <ArrowRight className="size-4 text-neutral-400 group-hover:text-foreground" />
                  </div>
                </Link>
                {form.stats.waiting > 0 && (
                  <Link href={`/dashboard/leads?pipeline=none&source=${form.sourceId}`} title="These leads are not in a pipeline yet. Review them and add them to one." className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 sm:inline-flex">
                    {form.stats.waiting} waiting
                    <ArrowRight className="size-3" />
                  </Link>
                )}
                <DeleteLeadFormButton formId={form.id} formName={form.name} />
              </div>
            )
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-16 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[#E9EEFC]"><FileText className="size-6 text-neutral-800" /></span>
          <h2 className="mt-5 text-lg font-bold text-foreground">{type ? "No forms of this type yet" : "Create your first form"}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">{type ? "Choose another type or create a new form." : "Start with an enquiry, email sign-up, or unsubscribe form. Publishing comes after the design is ready."}</p>
          <div className="mt-5"><CreateLeadFormDialog types={types} /></div>
        </div>
      )}
    </>
  )
}
