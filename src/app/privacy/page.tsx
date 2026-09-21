import type { Metadata } from "next"
import Link from "next/link"
import { Separator } from "@/components/ui/separator"

export const metadata: Metadata = { title: "Privacy policy" }

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 md:px-6">
      <Link href="/" className="text-muted-foreground text-sm hover:underline">
        ← Back to LeadHub
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Privacy policy</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Placeholder text — the operator of this LeadHub instance must replace this page with a
        real privacy policy before any customer signs up. Meta and Google require a public
        privacy policy URL for lead-ads integrations.
      </p>
      <Separator className="my-6" />
      <div className="prose prose-sm dark:prose-invert space-y-4 text-sm leading-relaxed">
        <p>
          LeadHub is a lead-collection CRM. Companies that use LeadHub (&quot;customers&quot;)
          connect their own lead sources — Meta Lead Ads, Google Forms, Microsoft Forms, Google
          Ads and website forms — and the personal data submitted through those forms
          (&quot;leads&quot;) is stored on the customer&apos;s behalf.
        </p>
        <h2 className="text-base font-semibold">What we store</h2>
        <p>
          For each lead: name, email, phone and any other field submitted through the connected
          form, plus the time it was received and which source it came from. Leads belong to the
          customer company, not to LeadHub.
        </p>
        <h2 className="text-base font-semibold">Deletion</h2>
        <p>
          A customer can delete any individual lead from their dashboard at any time. Company-wide
          export and delete tooling is on the roadmap.
        </p>
        <h2 className="text-base font-semibold">Third-party tokens</h2>
        <p>
          Access tokens used to read leads from Meta or Google Ads are encrypted at rest and never
          displayed after creation.
        </p>
        <h2 className="text-base font-semibold">Contact</h2>
        <p>Replace this section with the operator&apos;s real contact details.</p>
      </div>
    </div>
  )
}
