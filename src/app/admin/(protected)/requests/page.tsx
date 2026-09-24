import type { Metadata } from "next"
import Link from "next/link"
import { PhoneIncoming } from "lucide-react"
import { listCallbackRequests } from "@/lib/queries/admin"
import { EmptyState } from "@/components/empty-state"
import { CallbackRequestActions } from "@/components/admin/callback-request-actions"
import { formatDistanceToNow } from "date-fns"

export const metadata: Metadata = { title: "Callback Requests — LeadHub Admin" }

const STATUS_STYLE: Record<string, string> = {
  NEW: "border-amber-200 bg-amber-50 text-amber-700",
  CONTACTED: "border-blue-200 bg-blue-50 text-blue-700",
  CONVERTED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  DECLINED: "border-neutral-300 bg-neutral-100 text-neutral-500",
}

export default async function AdminRequestsPage() {
  const requests = await listCallbackRequests()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Callback Requests</h1>
        <p className="text-xs sm:text-sm text-neutral-600 mt-1">
          Everyone who asked to be called back from the public site. Speak to them, agree a plan, then
          &quot;Create client&quot; to actually provision their workspace.
        </p>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          icon={PhoneIncoming}
          title="No requests yet"
          description="Requests submitted from the public /request-callback page will show up here."
        />
      ) : (
        <div className="space-y-2">
          {requests.map((r) => (
            <div
              key={r.id}
              className="flex flex-col gap-3 rounded-2xl border border-[#E2DFD8] bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-neutral-900">{r.name}</p>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[r.status]}`}>
                    {r.status}
                  </span>
                  {r.convertedOrg && (
                    <Link
                      href={`/admin/clients/${r.convertedOrg.id}`}
                      className="text-[11px] font-semibold text-neutral-600 underline underline-offset-2 hover:text-neutral-900"
                    >
                      → {r.convertedOrg.name}
                    </Link>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-neutral-600">
                  {r.email}
                  {r.phone && ` · ${r.phone}`}
                  {r.companyName && ` · ${r.companyName}`}
                </p>
                {r.message && <p className="mt-1.5 text-xs text-neutral-500 leading-relaxed">{r.message}</p>}
                <p className="mt-1.5 text-[11px] text-neutral-400 font-mono">
                  {formatDistanceToNow(r.createdAt, { addSuffix: true })}
                </p>
              </div>

              <CallbackRequestActions
                id={r.id}
                status={r.status}
                name={r.name}
                email={r.email}
                companyName={r.companyName}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
