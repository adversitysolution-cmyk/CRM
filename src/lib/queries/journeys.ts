import "server-only"
import { prisma } from "@/lib/db"
import type { JourneyStatus } from "@prisma/client"

const PAGE_SIZE = 20

export const LISTABLE_JOURNEY_STATUSES = ["DRAFT", "ACTIVE", "PAUSED"] as const

export async function listJourneys(
  organizationId: string,
  filters: { q?: string; status?: JourneyStatus; page?: number }
) {
  const where = {
    organizationId,
    status: filters.status ?? { not: "ARCHIVED" as const },
    ...(filters.q ? { name: { contains: filters.q, mode: "insensitive" as const } } : {}),
  }
  const page = Math.max(1, filters.page || 1)
  const [total, journeys] = await Promise.all([
    prisma.journey.count({ where }),
    prisma.journey.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, name: true, description: true, status: true, createdAt: true, updatedAt: true, activatedAt: true, isPlan: true,
        _count: { select: { enrollments: true } },
      },
    }),
  ])
  return { journeys, total, page, pageSize: PAGE_SIZE }
}

export async function getJourney(organizationId: string, id: string) {
  return prisma.journey.findFirst({
    where: { id, organizationId, status: { not: "ARCHIVED" } },
    select: {
      id: true, name: true, description: true, status: true, createdAt: true, updatedAt: true, activatedAt: true, draftGraph: true, settings: true,
      createdBy: { select: { name: true } },
      _count: { select: { enrollments: true } },
    },
  })
}
