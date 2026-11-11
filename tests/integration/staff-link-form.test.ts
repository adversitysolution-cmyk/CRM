import { describe, expect, it, vi } from "vitest"
import { prisma } from "@/lib/db"
import { defaultLeadFormDefinition } from "@/lib/lead-form-definition"
import { POST } from "@/app/api/forms/[formId]/submit/route"
import { ensureStaffCodes } from "@/lib/staff-link"
import { hashPassword } from "@/lib/password"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

// Creates its own company and removes it afterwards.
describe("a walk-in customer fills the form with a salesperson's link or Staff ID", () => {
  it("gives the lead to that salesperson, and falls back to the form's usual owner otherwise", async () => {
    const marker = `staff-form-${Date.now()}`
    const organization = await prisma.organization.create({ data: { name: marker, companyType: "Retail", autoAssignLeads: false } })
    const users: string[] = []
    try {
      const make = async (name: string) => {
        const user = await prisma.user.create({ data: { email: `${name}-${marker}@example.com`, name, passwordHash: await hashPassword("a-very-long-test-password") } })
        users.push(user.id)
        await prisma.membership.create({ data: { userId: user.id, organizationId: organization.id, role: "TELECALLER" } })
        return user.id
      }
      const priya = await make("Priya")
      const ravi = await make("Ravi")
      const source = await prisma.leadSource.create({ data: { organizationId: organization.id, type: "FORM", name: "Store form", token: `${marker}-token`, defaultAssigneeId: ravi } })
      const form = await prisma.leadForm.create({ data: { organizationId: organization.id, sourceId: source.id, name: "Store form", kind: "LEAD_CAPTURE", status: "PUBLISHED", askStaffId: true, definition: defaultLeadFormDefinition("LEAD_CAPTURE", marker) } })
      await ensureStaffCodes(organization.id)
      const code = (await prisma.membership.findFirstOrThrow({ where: { organizationId: organization.id, userId: priya } })).staffCode!
      const submit = (email: string, extra: Record<string, unknown>) =>
        POST(new Request(`http://localhost:3000/api/forms/${form.id}/submit`, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ answers: { name: "Customer", email, phone: "+91 98765 43210", privacyAccepted: true }, ...extra }) }), { params: Promise.resolve({ formId: form.id }) })
      const ownerOf = async (email: string) => (await prisma.lead.findFirstOrThrow({ where: { organizationId: organization.id, email } })).assignedToId

      expect((await submit("link@example.com", { ref: code })).status).toBe(201)
      expect(await ownerOf("link@example.com")).toBe(priya)

      expect((await submit("typed@example.com", { ref: ` ${code.toLowerCase()} ` })).status).toBe(201)
      expect(await ownerOf("typed@example.com")).toBe(priya)

      expect((await submit("none@example.com", {})).status).toBe(201)
      expect(await ownerOf("none@example.com")).toBe(ravi)

      expect((await submit("wrong@example.com", { ref: "NOPE99" })).status).toBe(201)
      expect(await ownerOf("wrong@example.com")).toBe(ravi)

      await prisma.membership.updateMany({ where: { organizationId: organization.id, userId: priya }, data: { availableForLeads: false } })
      expect((await submit("away@example.com", { ref: code })).status).toBe(201)
      expect(await ownerOf("away@example.com")).toBe(ravi)

      const lead = await prisma.lead.findFirstOrThrow({ where: { organizationId: organization.id, email: "link@example.com" } })
      expect((lead.data as Record<string, unknown>).staff_ref).toBe("Priya")
      expect(await prisma.leadEvent.count({ where: { leadId: lead.id, type: "ASSIGNED", ownerId: priya } })).toBe(1)
      expect(await prisma.notification.count({ where: { recipientId: priya, type: "LEAD_ASSIGNED" } })).toBeGreaterThan(0)
    } finally {
      await prisma.organization.deleteMany({ where: { id: organization.id } })
      await prisma.user.deleteMany({ where: { id: { in: users } } })
    }
  }, 170_000)
})
