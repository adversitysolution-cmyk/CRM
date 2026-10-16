import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { CodeChecker } from "@/components/offers/code-checker"

export const metadata: Metadata = { title: "Check a code" }

export default async function CheckCodePage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link href="/dashboard/offers" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to offers</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Check a code</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">When a customer shows an offer code, enter it here to see if it is good and to mark it used.</p>
      </div>
      <CodeChecker timezone={organization.timezone} />
    </div>
  )
}
