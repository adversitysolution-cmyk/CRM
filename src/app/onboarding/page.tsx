import { redirect } from "next/navigation"
import type { Metadata } from "next"
import Link from "next/link"
import { Layers, Check } from "lucide-react"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/db"
import { OnboardingForm } from "@/components/onboarding-form"

export const metadata: Metadata = { title: "Set up your company" }

export default async function OnboardingPage() {
  const session = await getSession()
  if (!session) redirect("/login")
  if (session.user.isSuperAdmin) redirect("/admin")

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
  })
  if (membership) redirect("/dashboard")

  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-[#F5F8FF] px-4 py-12">
      {/* Brand Logo Header */}
      <Link href="/" className="mb-6 flex items-center gap-2.5 group">
        <div className="flex size-9 items-center justify-center rounded-xl bg-brand text-white shadow-sm transition-transform group-hover:scale-105">
          <Layers className="size-4.5 text-white" />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold tracking-tight text-foreground">
            LeadHub
          </span>
          <span className="rounded-md border border-[#DCE3F5] bg-[#E9EFFF] px-1.5 py-0.5 text-[11px] font-semibold text-neutral-700">
            CRM
          </span>
        </div>
      </Link>

      {/* Main Card */}
      <div className="w-full max-w-lg rounded-2xl border border-[#DCE3F5] bg-white p-6 sm:p-8 shadow-[0_16px_50px_rgba(0,0,0,0.05)]">
        <div className="mb-6">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE3F5] bg-[#F5F8FF] px-2.5 py-0.5 text-[11px] font-medium text-neutral-600 mb-3">
            <span>Step 2 of 2: Company Setup</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Tell us about your company</h1>
          <p className="mt-1.5 text-xs sm:text-sm text-neutral-600">
            This configures your dedicated workspace, time zone, and multi-tenant lead pipeline.
          </p>
        </div>

        <OnboardingForm />

        <div className="mt-6 pt-5 border-t border-[#E5EBFA] text-center text-xs text-neutral-500">
          You can edit company details, manage team roles, and add integrations anytime from Settings.
        </div>
      </div>

      {/* Trust Points */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-neutral-500">
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> Dedicated tenant isolation
        </span>
        <span className="flex items-center gap-1.5">
          <Check className="size-3 text-neutral-700" /> Unlimited lead sources
        </span>
      </div>
    </div>
  )
}
