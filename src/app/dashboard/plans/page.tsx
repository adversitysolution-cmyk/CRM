import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { CalendarRange } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { listFollowUpPlans } from "@/lib/queries/follow-up-plans"
import { NewPlanDialog } from "@/components/plans/new-plan-dialog"
import { PlanCard } from "@/components/plans/plan-card"

export const metadata: Metadata = { title: "Follow-up plans" }
export const dynamic = "force-dynamic"

export default async function FollowUpPlansPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { plans, lookups } = await listFollowUpPlans(organization.id)
  const followUp = plans.filter((plan) => plan.purpose === "FOLLOW_UP")
  const nurture = plans.filter((plan) => plan.purpose === "NURTURE")
  const afterSales = plans.filter((plan) => plan.purpose === "AFTER_SALES")
  const live = followUp.filter((plan) => plan.status === "ACTIVE")
  const everyoneBeforeLast = followUp.slice(0, -1).some((plan) => !plan.hasRules && plan.status === "ACTIVE")
  const noDefault = live.length > 0 && !live.some((plan) => !plan.hasRules)
  return (
    <div className="max-w-5xl space-y-6 pb-10">
      <div className="flex flex-col gap-4 border-b border-[#DDE5F7] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"><CalendarRange className="size-4" /> Sales</div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Follow-up plans</h1>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">
            What happens to a new lead, day by day, until they buy. Each lead gets one plan, chosen by the rules you set. The plan stops by itself when they buy, pauses when a person takes over, and a telecaller can move any lead earlier, later, or to another plan.
          </p>
        </div>
        <NewPlanDialog />
      </div>

      {everyoneBeforeLast && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">A live plan with no rules is for everyone, so plans below it never get a lead. Move it to the bottom.</p>}
      {noDefault && <p className="rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] p-3 text-xs text-neutral-700">No live plan is for everyone, so a lead that fits none of the rules gets no plan. That is fine if you want it that way. Otherwise make your last plan a catch-all by removing its rules.</p>}

      <h2 className="text-lg font-extrabold tracking-tight text-foreground">For new leads</h2>
      {followUp.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-14 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[#E9EEFC] text-neutral-800"><CalendarRange className="size-6" /></span>
          <h2 className="mt-5 text-lg font-bold text-foreground">No follow-up plan yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">Start from a ready-made 7, 14 or 30-day plan and change it to suit how your customers buy.</p>
          <div className="mt-5"><NewPlanDialog label="Create your first plan" /></div>
        </div>
      ) : (
        <div className="space-y-3">
          {followUp.map((plan, index) => <PlanCard key={plan.id} plan={plan} position={index + 1} total={followUp.length} lookups={lookups} />)}
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-[#DDE5F7] pt-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-foreground">For people who did not buy</h2>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">When a follow-up plan ends and the lead has not bought, a nurture plan takes over: a light, helpful message every month or so, and a call only if they show interest. Leads that stay silent are set aside as inactive, and come back by themselves if the person gets in touch.</p>
        </div>
        <NewPlanDialog purpose="NURTURE" label="New nurture plan" />
      </div>
      {nurture.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] p-6 text-center text-xs text-neutral-600">No nurture plan yet. Without one, leads that did not buy simply stop being followed up when their plan ends.</p>
      ) : (
        <div className="space-y-3">
          {nurture.map((plan, index) => <PlanCard key={plan.id} plan={plan} position={index + 1} total={nurture.length} lookups={lookups} />)}
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-[#DDE5F7] pt-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-foreground">After a purchase</h2>
          <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">When a customer buys, the sales plan stops and an after-sales plan starts: a thank-you with their receipt and warranty card, setup tips, a check-in call, a review request, and a few friendly nudges for accessories and friends. Use the rules to give laptops one plan and accessories another.</p>
        </div>
        <NewPlanDialog purpose="AFTER_SALES" label="New after-sales plan" />
      </div>
      {afterSales.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] p-6 text-center text-xs text-neutral-600">No after-sales plan yet. Without one, customers hear nothing from you once they have bought.</p>
      ) : (
        <div className="space-y-3">
          {afterSales.map((plan, index) => <PlanCard key={plan.id} plan={plan} position={index + 1} total={afterSales.length} lookups={lookups} />)}
        </div>
      )}
    </div>
  )
}