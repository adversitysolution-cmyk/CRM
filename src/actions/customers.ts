"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { requireOrg } from "@/lib/auth"
import { ingestNormalizedLeads } from "@/lib/ingest"
import { isEmail } from "@/lib/normalize"
import { checkPhone, countryForTimeZone } from "@/lib/phone"
import { parseCustomValues } from "@/lib/custom-fields"
import { listCustomFields } from "@/lib/queries/custom-fields"
import { interestChoicesSchema } from "@/lib/interest"
import { replaceLeadInterests } from "@/lib/interest-service"
import type { ActionResult } from "@/actions/auth"

const customerSchema = z.object({
  name: z.string().trim().min(1, "Enter the customer's name").max(120),
  phone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().max(200).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
  pipelineId: z.string().optional().nullable(),
  assigneeId: z.string().optional().nullable(),
  custom: z.record(z.string(), z.unknown()).optional().default({}),
  interests: interestChoicesSchema.optional().default([]),
})

export type AddCustomerResult = { id: string; possibleDuplicate: { id: string; name: string | null } | null }

/**
 * Adds one customer by hand. It goes through the same door as every other lead (ingest), so duplicate
 * checks, pipeline entry and journeys behave exactly as they do for forms and ads.
 */
export async function addCustomer(input: unknown): Promise<ActionResult<AddCustomerResult>> {
  const { organization, user, membership } = await requireOrg()
  if (membership.role === "TELECALLER") return { ok: false, message: "Your role cannot add customers" }
  const manager = membership.role === "OWNER" || membership.role === "ADMIN"

  const parsed = customerSchema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of parsed.error.issues) (fieldErrors[String(issue.path[0] ?? "form")] ??= []).push(issue.message)
    return { ok: false, message: parsed.error.issues[0]?.message, fieldErrors }
  }
  const { name, notes, pipelineId, assigneeId } = parsed.data
  const email = parsed.data.email.toLowerCase()
  const fieldErrors: Record<string, string[]> = {}
  if (email && !isEmail(email)) fieldErrors.email = ["Enter a valid email address"]
  const phone = parsed.data.phone ? checkPhone(parsed.data.phone, countryForTimeZone(organization.timezone)) : null
  if (phone && !phone.ok) fieldErrors.phone = [phone.message]

  const defs = await listCustomFields(organization.id, "LEAD")
  const custom = parseCustomValues(defs, parsed.data.custom)
  for (const [key, message] of Object.entries(custom.errors)) fieldErrors[`custom.${key}`] = [message]
  if (Object.keys(fieldErrors).length) return { ok: false, message: Object.values(fieldErrors)[0][0], fieldErrors }

  const [pipeline, assignee] = await Promise.all([
    pipelineId ? prisma.pipeline.findFirst({ where: { id: pipelineId, organizationId: organization.id }, select: { id: true } }) : null,
    manager && assigneeId
      ? prisma.membership.findFirst({
          where: { organizationId: organization.id, userId: assigneeId, role: { in: ["TELECALLER", "MEMBER"] }, user: { active: true } },
          select: { userId: true },
        })
      : null,
  ])
  if (pipelineId && !pipeline) return { ok: false, message: "Choose a valid pipeline" }
  if (manager && assigneeId && !assignee) return { ok: false, message: "Choose a valid team member" }

  const result = await ingestNormalizedLeads({
    organizationId: organization.id,
    // A business developer's own customers are theirs; an owner or admin decides, or leaves it unassigned.
    source: {
      type: "MANUAL",
      name: "Added manually",
      pipelineId: pipeline?.id ?? null,
      defaultAssigneeId: manager ? (assignee?.userId ?? null) : user.id,
    },
    leads: [{
      externalId: null,
      name,
      email: email || null,
      phone: phone?.ok ? phone.e164 : null,
      data: {},
    }],
    customValues: custom.values as Prisma.InputJsonObject,
  })
  const id = result.ids[0]
  if (!id) return { ok: false, message: "Could not add the customer. Try again" }

  if (parsed.data.interests.length) await replaceLeadInterests({ organizationId: organization.id, leadId: id, userId: user.id, choices: parsed.data.interests })

  // A note typed while adding shows in the customer's activity like any other note.
  if (notes) await prisma.leadNote.create({ data: { leadId: id, organizationId: organization.id, authorId: user.id, body: notes } })

  const created = await prisma.lead.findUnique({
    where: { id },
    select: { possibleDuplicateOf: { select: { id: true, name: true } } },
  })
  revalidatePath("/dashboard/leads")
  revalidatePath("/dashboard/products")
  revalidatePath("/dashboard")
  return { ok: true, data: { id, possibleDuplicate: created?.possibleDuplicateOf ?? null } }
}
