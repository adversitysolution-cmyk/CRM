import Link from "next/link"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ChevronLeft } from "lucide-react"
import { requireOrg } from "@/lib/auth"
import { listProductsForPicker } from "@/lib/queries/interests"
import { OfferForm } from "@/components/offers/offer-form"

export const metadata: Metadata = { title: "New offer" }

export default async function NewOfferPage() {
  const { organization, membership } = await requireOrg()
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard")
  const products = await listProductsForPicker(organization.id)
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/offers" className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-foreground"><ChevronLeft className="size-3.5" /> Back to offers</Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Create an offer</h1>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">An offer is something you give a customer, such as a discount or a free service. Each person gets their own code.</p>
      </div>
      <OfferForm initial={{ name: "", benefit: "", terms: "", startsOn: "", endsOn: "", maxRedemptions: "", productIds: [], status: "ACTIVE", codeType: "PERSONAL", sharedCode: "", oncePerCustomer: true }} products={products.map((product) => ({ id: product.id, name: product.name }))} />
    </div>
  )
}
