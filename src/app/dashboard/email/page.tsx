import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Mail } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { emailSendingConfigured } from "@/lib/mailer"
import { EmailSetup } from "@/components/email/email-setup"

export const metadata: Metadata = { title: "Email" }
export const dynamic = "force-dynamic"

export default async function EmailSetupPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const included = hasFeature(entitlementsOf(organization), "EMAIL")
  const senders = await prisma.campaignSender.findMany({ where: { organizationId: organization.id }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, verifiedAt: true } })
  return (
    <div className="max-w-3xl space-y-6 pb-10">
      <div className="border-b border-[#DDE5F7] pb-5">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500"><Mail className="size-4" /> Integrations</div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Email</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">Campaigns, journeys and offers send email from an address you own. Add the address, confirm it with a code we email to it, then send yourself a test.</p>
      </div>
      <EmailSetup included={included} serverReady={emailSendingConfigured()} senders={senders.map((sender) => ({ id: sender.id, name: sender.name, email: sender.email, verified: !!sender.verifiedAt }))} />
    </div>
  )
}
