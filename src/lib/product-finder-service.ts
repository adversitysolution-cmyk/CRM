import "server-only"
import { randomInt } from "node:crypto"
import { prisma } from "@/lib/db"
import { campaignPublicBase, campaignToken } from "@/lib/campaign-delivery"
import { formatINR } from "@/lib/currency"
import { sendMail } from "@/lib/mailer"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { buildFinderEmail } from "@/lib/product-finder-email"
import { buildQuestionnaire, describeWant, matchProducts, type FinderField, type FinderProduct, type FinderSubmission } from "@/lib/product-finder"
import { senderAddress } from "@/lib/stock-alerts"

/** What a customer can be offered: active products that have a type, with their versions and stock, and the type's questions. */
export async function loadCatalogue(organizationId: string) {
  const [types, fields, products] = await Promise.all([
    prisma.productType.findMany({ where: { organizationId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.customField.findMany({ where: { organizationId, entity: "PRODUCT", archivedAt: null, productTypeId: { not: null } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { key: true, label: true, variantOption: true, productTypeId: true } }),
    prisma.product.findMany({
      where: { organizationId, deletedAt: null, status: "ACTIVE", typeId: { not: null } },
      select: {
        id: true, name: true, productUrl: true, typeId: true, specValues: true,
        images: { orderBy: { position: "asc" }, take: 1, select: { fileId: true } },
        variants: { where: { archivedAt: null }, orderBy: { position: "asc" }, select: { id: true, label: true, optionValues: true, stockOnHand: true, price: true } },
      },
    }),
  ])
  const fieldsByType = new Map<string, FinderField[]>()
  for (const field of fields) {
    const list = fieldsByType.get(field.productTypeId!) ?? []
    list.push({ key: field.key, label: field.label, kind: field.variantOption ? "option" : "spec" })
    fieldsByType.set(field.productTypeId!, list)
  }
  const finderProducts: FinderProduct[] = products.map((product) => ({
    id: product.id,
    name: product.name,
    productUrl: product.productUrl,
    typeId: product.typeId,
    specValues: product.specValues as Record<string, unknown>,
    imageFileId: product.images[0]?.fileId ?? null,
    variants: product.variants.map((variant) => ({ id: variant.id, label: variant.label, optionValues: variant.optionValues as Record<string, string>, stock: variant.stockOnHand, price: variant.price === null ? null : Number(variant.price) })),
  }))
  return { types, fieldsByType, products: finderProducts, questionnaire: buildQuestionnaire(types, fieldsByType, finderProducts) }
}

const lowestPrice = (variants: { price: number | null }[]) => {
  const prices = variants.flatMap((variant) => (variant.price === null ? [] : [variant.price]))
  return prices.length ? Math.min(...prices) : null
}

export type FinderResult = {
  outcome: "IN_STOCK" | "OUT_OF_STOCK" | "NOT_IN_CATALOGUE"
  matches: { title: string; price: string | null; imageUrl: string | null; url: string | null }[]
  emailed: boolean
}

const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"
export function generateChannelCode() {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("")
}

export type RecordEnquiryInput = {
  channelId: string | null
  formId: string | null
  source: "QR" | "FORM"
  /** The product type being asked about, or null when the form is not tied to a product type. */
  typeId: string | null
  /** What they chose, keyed by the catalogue field key. */
  selections: Record<string, string>
  /** Everything else they said, in words. */
  other: string
  name: string
  email: string
  phone: string
  consent: boolean
}

/**
 * Saves what someone asked for and works out the answer: do we have it, do we stock it but none is left, or do we not carry it.
 * When we have it and they agreed to be emailed, the link is sent now, once. Anyone who asks for the same thing twice is kept once,
 * so they keep their place in line and nobody can fill the list by pressing Send repeatedly.
 */
export async function recordEnquiry({ organization, input }: { organization: { id: string; name: string; timezone: string }; input: RecordEnquiryInput }) {
  const catalogue = await loadCatalogue(organization.id)
  const type = input.typeId ? (catalogue.types.find((item) => item.id === input.typeId) ?? null) : null
  if (input.typeId && !type) return { ok: false as const, message: "Please choose what you are looking for" }
  const fields = type ? (catalogue.fieldsByType.get(type.id) ?? []) : []
  const phone = input.phone ? checkPhone(input.phone, countryForTimeZone(organization.timezone)) : null
  if (phone && !phone.ok) return { ok: false as const, message: phone.message }

  // Only answers to this type's own questions count; anything else is ignored.
  const selections: Record<string, string> = {}
  for (const field of fields) if (input.selections[field.key]?.trim()) selections[field.key] = input.selections[field.key].trim()
  const match = type ? matchProducts(catalogue.products.filter((product) => product.typeId === type.id), fields, selections) : { outcome: "NOT_IN_CATALOGUE" as const, inStock: [], outOfStock: [] }
  const wantText = (type ? describeWant(type.name, fields, selections, input.other) : input.other.trim() || "Not said").slice(0, 300)
  const first = match.outcome === "IN_STOCK" ? match.inStock : match.outcome === "OUT_OF_STOCK" ? match.outOfStock : []
  const chosenProduct = first[0]?.product ?? null

  const base = {
    organizationId: organization.id,
    channelId: input.channelId,
    formId: input.formId,
    source: input.source,
    name: input.name || null,
    email: input.email,
    emailNormalized: input.email,
    phone: phone?.ok ? phone.e164 : null,
    typeId: type?.id ?? null,
    typeName: type?.name ?? null,
    selections: fields.flatMap((field) => (selections[field.key] ? [{ label: field.label, value: selections[field.key] }] : [])),
    wantText,
    outcome: match.outcome,
    productId: chosenProduct?.id ?? null,
    productName: chosenProduct?.name ?? null,
    variantIds: first.flatMap((item) => item.variants.map((variant) => variant.id)).slice(0, 50),
    consentEmail: input.consent,
    notes: input.other || null,
  }
  const existing = await prisma.productEnquiry.findFirst({ where: { organizationId: organization.id, emailNormalized: input.email, typeId: type?.id ?? null, wantText, status: "OPEN" }, select: { id: true } })
  const row = existing
    ? await prisma.productEnquiry.update({ where: { id: existing.id }, data: { outcome: base.outcome, productId: base.productId, productName: base.productName, variantIds: base.variantIds, name: base.name ?? undefined, phone: base.phone ?? undefined }, select: { id: true } })
    : await prisma.productEnquiry.create({ data: base, select: { id: true } })

  const publicBase = campaignPublicBase()
  const matches = match.inStock.slice(0, 5).map((item) => ({
    title: item.variants.length === 1 && item.variants[0].label ? `${item.product.name} (${item.variants[0].label})` : item.product.name,
    price: lowestPrice(item.variants) === null ? null : formatINR(lowestPrice(item.variants)!, { maximumFractionDigits: 0 }),
    imageUrl: item.product.imageFileId ? `${publicBase}/api/product-images/${item.product.imageFileId}` : null,
    url: item.product.productUrl,
  }))

  let emailed = false
  // We have it: send the link now, once. This answers their own request; it is not a marketing message.
  if (match.outcome === "IN_STOCK" && !existing && input.consent) {
    emailed = await deliverLink({ organization, rowId: row.id, name: input.name || null, email: input.email, wantText, items: matches })
  }
  const result: FinderResult = { outcome: match.outcome, matches, emailed }
  return { ok: true as const, result }
}

type LinkItem = { title: string; price: string | null; imageUrl: string | null; url: string | null }

/** Emails the "we have it" message and stamps the time it went. Returns whether the mail was accepted. */
async function deliverLink({ organization, rowId, name, email, wantText, items }: { organization: { name: string }; rowId: string; name: string | null; email: string; wantText: string; items: LinkItem[] }) {
  const publicBase = campaignPublicBase()
  const unsubscribeUrl = `${publicBase}/api/enquiries/unsubscribe/${rowId}?token=${campaignToken("enquiry-unsub", rowId)}`
  const mail = buildFinderEmail({ organizationName: organization.name, recipientName: name, wantText, items, unsubscribeUrl })
  const fromAddress = senderAddress()
  const sent = await sendMail({
    to: name ? { name: name.replace(/[\r\n"]/g, " "), address: email } : email,
    from: fromAddress ? { name: organization.name.replace(/[\r\n"]/g, " "), address: fromAddress } : undefined,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  })
  if (!sent.ok) return false
  await prisma.productEnquiry.update({ where: { id: rowId }, data: { emailedAt: new Date() } })
  return true
}

/**
 * Sends (or sends again) the "we have it" link to one person, using the stock as it is right now. Used when the first email did not
 * go, or the person asked for something that has since arrived. Refuses anyone who did not agree to email or has unsubscribed.
 */
export async function sendEnquiryLink({ organization, id }: { organization: { id: string; name: string }; id: string }): Promise<{ ok: true } | { ok: false; message: string }> {
  const row = await prisma.productEnquiry.findFirst({ where: { id, organizationId: organization.id } })
  if (!row) return { ok: false, message: "Not found" }
  if (!row.email || !row.emailNormalized) return { ok: false, message: "This person has no email address" }
  if (!row.consentEmail) return { ok: false, message: "This person did not agree to be emailed" }
  const blocked = await prisma.campaignSuppression.findUnique({ where: { organizationId_emailNormalized: { organizationId: organization.id, emailNormalized: row.emailNormalized } }, select: { id: true } })
  if (blocked) return { ok: false, message: "This person has unsubscribed or their address bounced" }

  const catalogue = await loadCatalogue(organization.id)
  const wanted = new Set(row.variantIds)
  const publicBase = campaignPublicBase()
  const items: LinkItem[] = catalogue.products
    .filter((product) => product.id === row.productId || product.variants.some((variant) => wanted.has(variant.id)))
    .map((product) => ({ product, variants: product.variants.filter((variant) => variant.stock > 0 && (wanted.size === 0 || wanted.has(variant.id))) }))
    .filter((item) => item.variants.length > 0)
    .slice(0, 5)
    .map(({ product, variants }) => ({
      title: variants.length === 1 && variants[0].label ? `${product.name} (${variants[0].label})` : product.name,
      price: lowestPrice(variants) === null ? null : formatINR(lowestPrice(variants)!, { maximumFractionDigits: 0 }),
      imageUrl: product.imageFileId ? `${publicBase}/api/product-images/${product.imageFileId}` : null,
      url: product.productUrl,
    }))
  if (items.length === 0) return { ok: false, message: "None of what they asked for is in stock right now" }
  const sent = await deliverLink({ organization, rowId: row.id, name: row.name, email: row.email, wantText: row.wantText, items })
  if (!sent) return { ok: false, message: "The email could not be sent. Try again in a moment" }
  if (row.outcome !== "IN_STOCK") await prisma.productEnquiry.update({ where: { id: row.id }, data: { outcome: "IN_STOCK" } })
  return { ok: true }
}

/** The automatic product finder behind a QR code that has no form of its own. */
export async function submitEnquiry({ channel, organization, input }: { channel: { id: string }; organization: { id: string; name: string; timezone: string }; input: FinderSubmission }) {
  return recordEnquiry({
    organization,
    input: { channelId: channel.id, formId: null, source: "QR", typeId: input.typeId, selections: input.selections, other: input.other, name: input.name, email: input.email, phone: input.phone, consent: true },
  })
}
