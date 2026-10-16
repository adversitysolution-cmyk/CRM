import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/db"
import { campaignPublicBase, campaignToken, validCampaignToken } from "@/lib/campaign-delivery"
import { formatINR } from "@/lib/currency"
import { displayCustomValue } from "@/lib/custom-fields"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Product details", robots: { index: false, follow: false } }

/**
 * The page behind "View details" in a back-in-stock email. It looks at the stock at the moment it is opened: if the item is
 * still available it shows the details, and if it has sold out in the meantime it says so kindly instead of showing an offer that is gone.
 */
export default async function StockDetailsPage({ params, searchParams }: { params: Promise<{ recipientId: string }>; searchParams: Promise<{ token?: string }> }) {
  const { recipientId } = await params
  const { token = "" } = await searchParams
  if (!validCampaignToken("stock-view", recipientId, token)) notFound()
  const recipient = await prisma.stockAlertRecipient.findUnique({
    where: { id: recipientId },
    select: {
      id: true, clickedAt: true,
      organization: { select: { name: true, subscriptionStatus: true } },
      alert: { select: { variant: { select: { id: true, label: true, stockOnHand: true, price: true, archivedAt: true } }, product: { select: { id: true, name: true, description: true, productUrl: true, specValues: true, typeId: true, deletedAt: true, status: true, images: { orderBy: { position: "asc" }, take: 1, select: { fileId: true } } } } } },
    },
  })
  if (!recipient || recipient.organization.subscriptionStatus === "SUSPENDED") notFound()
  const { variant, product } = recipient.alert
  if (product.deletedAt || variant.archivedAt) notFound()
  if (!recipient.clickedAt) await prisma.stockAlertRecipient.updateMany({ where: { id: recipient.id, clickedAt: null }, data: { clickedAt: new Date() } })

  const title = variant.label ? `${product.name} (${variant.label})` : product.name
  const available = product.status === "PAUSED" ? 0 : variant.stockOnHand
  const fields = product.typeId ? await prisma.customField.findMany({ where: { entity: "PRODUCT", productTypeId: product.typeId, archivedAt: null, variantOption: false }, orderBy: { position: "asc" } }) : []
  const specs = (product.specValues ?? {}) as Record<string, unknown>
  const details = fields.flatMap((field) => {
    const value = displayCustomValue({ type: field.type }, specs[field.key])
    return value ? [{ label: field.label, value }] : []
  })
  const base = campaignPublicBase()

  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <p className="text-center text-sm font-bold text-[#243053]">{recipient.organization.name}</p>
        <div className="space-y-4 rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(18,18,200,0.5)]">
          {product.images[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/product-images/${product.images[0].fileId}`} alt={title} className="mx-auto max-h-72 rounded-2xl object-contain" />
          )}
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0B1020]">{title}</h1>
          {available > 0 ? (
            <>
              {variant.price !== null && <p className="text-2xl font-extrabold text-[#1212C8]">{formatINR(Number(variant.price), { maximumFractionDigits: 0 })}</p>}
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{available === 1 ? "1 is available right now." : `${available} are available right now.`} We cannot hold items, so it goes to whoever acts first.</p>
              {product.description && <p className="text-sm leading-relaxed text-[#4B5575]">{product.description}</p>}
              {details.length > 0 && (
                <dl className="space-y-1.5 text-sm">
                  {details.map((item) => <div key={item.label} className="flex justify-between gap-3"><dt className="text-[#6B7390]">{item.label}</dt><dd className="font-semibold text-[#0B1020]">{item.value}</dd></div>)}
                </dl>
              )}
              {product.productUrl ? (
                <a href={product.productUrl} className="block rounded-xl bg-[#1212C8] px-5 py-3 text-center text-sm font-bold text-white" rel="noopener noreferrer">See it on our website</a>
              ) : (
                <p className="text-sm text-[#4B5575]">To get it, reply to the email we sent you.</p>
              )}
            </>
          ) : (
            <p className="rounded-xl bg-amber-50 px-3 py-3 text-sm leading-relaxed text-amber-900">{product.status === "PAUSED" ? "Sorry, this product is not available right now." : "Sorry, this one has sold out since we emailed you. You asked about it, so we will let you know when more arrive."}</p>
          )}
        </div>
        <p className="text-center text-xs text-[#6B7390]">
          You are getting this because you asked {recipient.organization.name} about this product.{" "}
          <a className="underline" href={`${base}/api/stock-alerts/unsubscribe/${recipient.id}?token=${campaignToken("stock-unsub", recipient.id)}`}>Unsubscribe</a>
        </p>
      </div>
    </main>
  )
}
