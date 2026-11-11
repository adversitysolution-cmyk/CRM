import "server-only"
import type { Prisma } from "@prisma/client"

export type EnquiryFilters = { outcome?: string; status?: string; channel?: string; q?: string }

/** The filters of the Interested list as a database condition. Used by the page and by the export, so they always agree. */
export function enquiryWhere(organizationId: string, filters: EnquiryFilters): Prisma.ProductEnquiryWhereInput {
  const where: Prisma.ProductEnquiryWhereInput = { organizationId }
  if (filters.outcome === "waiting") where.outcome = "OUT_OF_STOCK"
  else if (filters.outcome === "notstocked") where.outcome = "NOT_IN_CATALOGUE"
  else if (filters.outcome === "had") where.outcome = "IN_STOCK"
  if (filters.status === "closed") where.status = "CLOSED"
  else if (filters.status !== "all") where.status = "OPEN"
  if (filters.channel === "import") where.source = "IMPORT"
  else if (filters.channel) where.channelId = filters.channel
  if (filters.q) where.OR = [{ name: { contains: filters.q, mode: "insensitive" } }, { email: { contains: filters.q, mode: "insensitive" } }, { wantText: { contains: filters.q, mode: "insensitive" } }, { productName: { contains: filters.q, mode: "insensitive" } }]
  return where
}
