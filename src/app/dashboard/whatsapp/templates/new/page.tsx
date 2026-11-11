import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { hasFeature } from "@/lib/entitlements"
import { entitlementsOf } from "@/lib/plan-service"
import { TemplateForm } from "@/components/whatsapp/template-form"

export const metadata: Metadata = { title: "New WhatsApp template" }

export default async function NewTemplatePage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  if (!hasFeature(entitlementsOf(organization), "WA_CAMPAIGNS")) redirect("/dashboard/whatsapp/templates")
  return (
    <div className="space-y-5">
      <Link href="/dashboard/whatsapp/templates" className="inline-flex items-center gap-1 text-xs text-neutral-500 transition-colors hover:text-neutral-800"><ChevronLeft className="size-3.5" />All templates</Link>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">New template</h1>
        <p className="mt-1 max-w-2xl text-xs text-neutral-600 sm:text-sm">A template is a message Meta has approved in advance. It is the only kind you can send to someone who has not written to you in the last 24 hours.</p>
      </div>
      <TemplateForm companyName={organization.name} />
    </div>
  )
}
