import type { Metadata } from "next"
import Link from "next/link"
import { Layers } from "lucide-react"
import { prisma } from "@/lib/db"
import { formatINR } from "@/lib/currency"
import { FEATURE_CATALOGUE, formatLimit, limitOf } from "@/lib/entitlements"
import { loadPlans } from "@/lib/plan-service"
import { NewCustomPlanButton } from "@/components/admin/new-custom-plan-button"

export const metadata: Metadata = { title: "Plans" }

export default async function AdminPlansPage() {
  const [plans, counts] = await Promise.all([
    loadPlans({ includeCustom: true }),
    prisma.organization.groupBy({ by: ["planDefinitionId", "planVersionId"], _count: { _all: true } }),
  ])
  const clientsOn = (planId: string) => counts.filter((row) => row.planDefinitionId === planId).reduce((sum, row) => sum + row._count._all, 0)
  const clientsOnOlder = (planId: string, latestVersionId: string | null) =>
    counts.filter((row) => row.planDefinitionId === planId && row.planVersionId !== latestVersionId).reduce((sum, row) => sum + row._count._all, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Plans</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">
            What each plan includes and how much. Edit a plan and choose whether current clients move to the new version or only new clients get it.
            Every edit is saved as a new version, so nothing is lost.
          </p>
        </div>
        <NewCustomPlanButton plans={plans.filter((plan) => !plan.isCustom).map((plan) => ({ id: plan.id, name: plan.name }))} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {plans.map((plan) => {
          const total = clientsOn(plan.id)
          const older = clientsOnOlder(plan.id, plan.entitlements.versionId)
          return (
            <Link key={plan.id} href={`/admin/plans/${plan.id}`} className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs transition-colors hover:border-brand/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-bold text-foreground">{plan.name}</h2>
                    {plan.isCustom && <span className="rounded-md border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">Custom</span>}
                    <span className="rounded-md border border-[#DCE3F5] bg-[#ECF1FF] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-600">Version {plan.entitlements.version}</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-foreground">{plan.entitlements.priceMonthly === null ? "No list price set" : `${formatINR(plan.entitlements.priceMonthly, { maximumFractionDigits: 0 })} a month`}</p>
                </div>
                <Layers className="size-5 shrink-0 text-neutral-300" />
              </div>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {FEATURE_CATALOGUE.filter((feature) => plan.entitlements.features.includes(feature.key)).map((feature) => (
                  <li key={feature.key} className="rounded-md bg-[#F1F5FF] px-2 py-0.5 text-[10px] font-semibold text-neutral-700">{feature.label}</li>
                ))}
                {plan.entitlements.features.length === 0 && <li className="text-[11px] text-neutral-400">No features switched on</li>}
              </ul>
              <p className="mt-3 text-[11px] text-neutral-500">
                WhatsApp numbers {formatLimit(limitOf(plan.entitlements, "waNumbers"))} · marketing messages a month {formatLimit(limitOf(plan.entitlements, "waMarketingPerMonth"))}
              </p>
              <p className="mt-3 border-t border-[#EEF2FB] pt-3 text-xs text-neutral-600">
                <span className="font-semibold text-foreground">{total}</span> client{total === 1 ? "" : "s"} on this plan
                {older > 0 && <span className="ml-1 text-amber-700">· {older} on an older version</span>}
              </p>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
