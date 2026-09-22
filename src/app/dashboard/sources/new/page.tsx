import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { NewSourceWizard } from "@/components/sources/new-source-wizard"

export const metadata: Metadata = { title: "Add source" }

export default async function NewSourcePage() {
  const { membership } = await requireOrg()
  requireNonTelecaller(membership)
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Add a lead source</h1>
        <p className="text-muted-foreground text-sm">
          Choose where your leads come from.
        </p>
      </div>
      <NewSourceWizard />
    </div>
  )
}
