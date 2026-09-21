import type { Metadata } from "next"
import { requireOrg } from "@/lib/auth"
import { NewSourceWizard } from "@/components/sources/new-source-wizard"

export const metadata: Metadata = { title: "Add source" }

export default async function NewSourcePage() {
  await requireOrg()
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
