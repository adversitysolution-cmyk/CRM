import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { after } from "next/server"
import { prisma } from "@/lib/db"
import { env } from "@/lib/env"
import { formatINR } from "@/lib/currency"
import { recordView } from "@/lib/tracked-links"
import { linkIsOpen } from "@/lib/link-rules"

export const dynamic = "force-dynamic"

/** The website address with this link's tag added, so the website snippet knows which customer is arriving. Left as it was if it is not a plain web address. */
function withVisitorTag(address: string, token: string): string {
  try {
    const url = new URL(address)
    if (url.protocol !== "http:" && url.protocol !== "https:") return address
    url.searchParams.set("lhv", token)
    return url.toString()
  } catch {
    return address
  }
}

async function load(token: string) {
  const link = await prisma.trackedLink.findUnique({
    where: { token },
    select: {
      kind: true,
      revokedAt: true,
      expiresAt: true,
      organization: { select: { id: true, name: true, subscriptionStatus: true } },
      product: {
        select: {
          name: true,
          description: true,
          productUrl: true,
          status: true,
          deletedAt: true,
          images: { orderBy: { position: "asc" }, take: 6, select: { fileId: true } },
          variants: { where: { archivedAt: null }, orderBy: { position: "asc" }, select: { id: true, label: true, price: true, stockOnHand: true } },
        },
      },
    },
  })
  if (!link || link.kind !== "PRODUCT" || !link.product || link.organization.subscriptionStatus === "SUSPENDED" || !linkIsOpen(link)) return null
  const account = await prisma.whatsAppAccount.findFirst({ where: { organizationId: link.organization.id, isTest: false, status: "CONNECTED" }, orderBy: { connectedAt: "asc" }, select: { displayPhone: true } })
  return { company: link.organization.name, product: link.product, whatsappDigits: account?.displayPhone.replace(/\D/g, "") ?? null }
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const data = await load((await params).token)
  if (!data) return { title: "Not found", robots: { index: false, follow: false } }
  const image = data.product.images[0] ? `${env.APP_URL.replace(/\/$/, "")}/api/product-images/${data.product.images[0].fileId}` : undefined
  return {
    title: `${data.product.name} · ${data.company}`,
    description: data.product.description?.slice(0, 160) ?? `${data.product.name} from ${data.company}`,
    robots: { index: false, follow: false },
    openGraph: { title: data.product.name, description: data.product.description?.slice(0, 160) ?? `From ${data.company}`, images: image ? [image] : undefined },
  }
}

export default async function ProductLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const data = await load(token)
  if (!data) notFound()
  const userAgent = (await headers()).get("user-agent")
  after(() => recordView(token, userAgent))
  const { product, company, whatsappDigits } = data
  const gone = product.deletedAt !== null || product.status !== "ACTIVE"
  const message = encodeURIComponent(`Hi, I would like to know more about ${product.name}.`)

  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-8 text-neutral-900">
      <div className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-[#DCE3F5] bg-white shadow-sm">
        {product.images.length > 0 && !gone && (
          <div className="flex snap-x gap-2 overflow-x-auto bg-[#ECF1FF] p-2">
            {product.images.map((image) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={image.fileId} src={`/api/product-images/${image.fileId}`} alt={product.name} className="h-64 w-auto max-w-full shrink-0 snap-center rounded-2xl object-cover" />
            ))}
          </div>
        )}
        <div className="space-y-5 p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{company}</p>
          <h1 className="text-2xl font-extrabold tracking-tight">{product.name}</h1>
          {gone ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">This item is not available right now. Message us and we will suggest something similar.</p>
          ) : (
            <>
              {product.description && <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">{product.description}</p>}
              {product.variants.length > 0 && (
                <ul className="divide-y divide-[#EEF2FC] rounded-2xl border border-[#E5EBFA]">
                  {product.variants.map((variant) => (
                    <li key={variant.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div>
                        <p className="font-semibold">{variant.label || "Standard"}</p>
                        <p className={`text-xs font-medium ${variant.stockOnHand > 0 ? "text-emerald-700" : "text-neutral-500"}`}>{variant.stockOnHand > 0 ? "In stock" : "Out of stock. Ask us to let you know when it is back"}</p>
                      </div>
                      <p className="shrink-0 font-bold tabular-nums">{variant.price === null ? "Ask for price" : formatINR(Number(variant.price), { maximumFractionDigits: 0 })}</p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            {whatsappDigits && (
              <a href={`https://wa.me/${whatsappDigits}?text=${message}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#1DA851] px-4 text-sm font-semibold text-white hover:opacity-90">
                Message us on WhatsApp
              </a>
            )}
            {product.productUrl && !gone && (
              <a href={withVisitorTag(product.productUrl, token)} rel="noopener noreferrer" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[#C7D1EE] bg-white px-4 text-sm font-semibold hover:bg-[#ECF1FF]">
                See it on our website
              </a>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
