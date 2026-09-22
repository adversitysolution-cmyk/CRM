import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Megaphone, ArrowUpRight } from "lucide-react"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { listCampaignsForOrg } from "@/lib/queries/campaigns"
import { CreateCampaignDialog } from "@/components/campaigns/create-campaign-dialog"
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge"
import { EmptyState } from "@/components/empty-state"
import { format } from "date-fns"

export const metadata: Metadata = { title: "Campaigns" }

export default async function CampaignsPage() {
  const { organization, membership } = await requireOrg()
  requireNonTelecaller(membership)
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard/leads")

  const campaigns = await listCampaignsForOrg(organization.id)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Campaigns</h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-600">
            Named pushes — tag leads into one, track it as a group, converge on results.
          </p>
        </div>
        <CreateCampaignDialog />
      </div>

      {campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No campaigns yet"
          description="Create one for a festival push, a source launch, or any group of leads you want to track and follow up on together."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((c) => (
            <Link
              key={c.id}
              href={`/dashboard/campaigns/${c.id}`}
              className="group flex flex-col gap-3 rounded-2xl border border-[#E2DFD8] bg-white p-5 shadow-2xs transition-all hover:border-neutral-300 hover:shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-neutral-900">{c.name}</p>
                  {c.description && <p className="mt-0.5 line-clamp-2 text-[11px] text-neutral-500">{c.description}</p>}
                </div>
                <ArrowUpRight className="size-3.5 shrink-0 text-neutral-300 transition-colors group-hover:text-neutral-600" />
              </div>
              <CampaignStatusBadge status={c.status} />
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <span className="block text-lg font-extrabold text-neutral-900 tabular-nums">{c.leadCount}</span>
                  <span className="text-[10px] text-neutral-500">leads</span>
                </div>
                <div>
                  <span className="block text-lg font-extrabold text-emerald-700 tabular-nums">{c.convertedCount}</span>
                  <span className="text-[10px] text-neutral-500">converted</span>
                </div>
              </div>
              {(c.startDate || c.endDate) && (
                <p className="text-[11px] text-neutral-400">
                  {c.startDate ? format(c.startDate, "MMM d, yyyy") : "—"} – {c.endDate ? format(c.endDate, "MMM d, yyyy") : "—"}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
