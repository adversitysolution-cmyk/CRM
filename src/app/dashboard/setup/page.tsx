import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ListChecks } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { getSetupStatus } from "@/lib/setup-status"
import { GetStarted } from "@/components/setup/get-started"

export const metadata: Metadata = { title: "Get started" }
export const dynamic = "force-dynamic"

export default async function SetupPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const { status } = await getSetupStatus(organization)
  return (
    <div className="max-w-3xl space-y-6 pb-10">
      <div className="border-b border-[#DDE5F7] pb-5">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"><ListChecks className="size-4" /> Setup</div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Get started</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">The steps that make LeadHub work for your business, in the order that works. A step that needs another one first waits until that one is done, and any feature that needs a step will bring you back here.</p>
      </div>
      <GetStarted status={status} />
    </div>
  )
}
