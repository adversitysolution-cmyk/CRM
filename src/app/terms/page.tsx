import type { Metadata } from "next"
import Link from "next/link"
import { Separator } from "@/components/ui/separator"

export const metadata: Metadata = { title: "Terms of service" }

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 md:px-6">
      <Link href="/" className="text-muted-foreground text-sm hover:underline">
        ← Back to LeadHub
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Terms of service</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Placeholder text — the operator of this LeadHub instance must replace this page with real
        terms before any customer signs up.
      </p>
      <Separator className="my-6" />
      <div className="prose prose-sm dark:prose-invert space-y-4 text-sm leading-relaxed">
        <h2 className="text-base font-semibold">Service</h2>
        <p>
          LeadHub ingests, stores and exports leads submitted through sources you connect. You are
          responsible for having the right to collect and process the personal data in those
          leads.
        </p>
        <h2 className="text-base font-semibold">Accounts</h2>
        <p>
          You are responsible for keeping your password and API keys confidential. Revoke a key
          immediately if you suspect it has been exposed.
        </p>
        <h2 className="text-base font-semibold">Availability</h2>
        <p>
          The service is provided on a best-effort basis. Replace this section with the
          operator&apos;s real terms, including any service-level commitments.
        </p>
      </div>
    </div>
  )
}
