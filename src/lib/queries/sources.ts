import "server-only"
import { prisma } from "@/lib/db"
import type { SourceType } from "@prisma/client"

export async function listSourcesForOrg(organizationId: string) {
  const sources = await prisma.leadSource.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { leads: true } }, leadForm: { select: { id: true, deletedAt: true } } },
  })
  return sources
}

export async function getSourceForOrg(organizationId: string, id: string) {
  return prisma.leadSource.findFirst({
    where: { id, organizationId },
    include: { _count: { select: { leads: true } } },
  })
}

export async function getRecentLeadsForSource(organizationId: string, sourceId: string, take = 20) {
  return prisma.lead.findMany({
    where: { organizationId, sourceId },
    orderBy: { receivedAt: "desc" },
    take,
  })
}

export async function findActiveSourceByExternalRef(type: SourceType, externalRef: string) {
  return prisma.leadSource.findFirst({ where: { type, externalRef, active: true } })
}

export async function findSourceByToken(token: string) {
  return prisma.leadSource.findUnique({ where: { token } })
}
