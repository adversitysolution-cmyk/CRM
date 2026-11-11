import "server-only"
import { prisma } from "@/lib/db"
import { cleanChoices, MAX_INTERESTS_PER_LEAD, type InterestChoice } from "@/lib/interest"

/**
 * Sets the products a customer is interested in. A product already on the list keeps its original date, because that date is
 * the customer's place in line when stock arrives. Anything not in `choices` is removed.
 */
export async function replaceLeadInterests({ organizationId, leadId, userId, choices }: { organizationId: string; leadId: string; userId: string | null; choices: InterestChoice[] }) {
  const products = await prisma.product.findMany({
    where: { organizationId, deletedAt: null, id: { in: choices.map((choice) => choice.productId) } },
    select: { id: true, variants: { where: { archivedAt: null }, select: { id: true } } },
  })
  const allowed = new Map(products.map((product) => [product.id, new Set(product.variants.map((variant) => variant.id))]))
  const clean = cleanChoices(choices, allowed).slice(0, MAX_INTERESTS_PER_LEAD)
  const existing = await prisma.leadInterest.findMany({ where: { leadId, organizationId }, select: { id: true, productId: true } })
  const byProduct = new Map(existing.map((row) => [row.productId, row.id]))

  await prisma.$transaction([
    prisma.leadInterest.deleteMany({ where: { leadId, organizationId, productId: { notIn: clean.map((choice) => choice.productId) } } }),
    ...clean.map((choice) =>
      byProduct.has(choice.productId)
        ? prisma.leadInterest.update({ where: { id: byProduct.get(choice.productId) }, data: { variantIds: choice.variantIds } })
        : prisma.leadInterest.create({ data: { organizationId, leadId, productId: choice.productId, variantIds: choice.variantIds, createdById: userId } }),
    ),
  ])
  return clean.length
}
