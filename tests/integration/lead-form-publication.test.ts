import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
import { prisma } from "@/lib/db";
import { defaultLeadFormDefinition } from "@/lib/lead-form-definition";
import { queryCampaignAudience } from "@/lib/campaign-audience";
import { POST } from "@/app/api/forms/[formId]/submit/route";
import { archiveLeadForm } from "@/lib/lead-form-lifecycle";

describe("published lead form", () => {
  it("creates one lead and submission under its source, then blocks repeat email", async () => {
    const marker = `published-form-${Date.now()}`;
    const organization = await prisma.organization.create({
      data: { name: marker, companyType: "Software" },
    });
    try {
      const source = await prisma.leadSource.create({
        data: {
          organizationId: organization.id,
          type: "FORM",
          name: "Diwali enquiry",
          token: `${marker}-token`,
        },
      });
      const form = await prisma.leadForm.create({
        data: {
          organizationId: organization.id,
          sourceId: source.id,
          name: "Diwali enquiry",
          kind: "LEAD_CAPTURE",
          status: "PUBLISHED",
          definition: defaultLeadFormDefinition("LEAD_CAPTURE", marker),
        },
      });
      const request = (email: string) =>
        new Request(`http://localhost:3000/api/forms/${form.id}/submit`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
          },
          body: JSON.stringify({
            answers: {
              name: "Jane Doe",
              email,
              phone: "+91 98765 43210",
              privacyAccepted: true,
            },
          }),
        });
      const first = await POST(request(" Jane@Example.com "), {
        params: Promise.resolve({ formId: form.id }),
      });
      expect(first.status).toBe(201);
      const second = await POST(request("jane@example.com"), {
        params: Promise.resolve({ formId: form.id }),
      });
      expect(second.status).toBe(409);
      const submissions = await prisma.leadFormSubmission.findMany({
        where: { formId: form.id },
        include: { lead: true },
      });
      expect(submissions).toHaveLength(1);
      expect(submissions[0]?.lead).toMatchObject({
        sourceId: source.id,
        sourceType: "FORM",
        sourceName: "Diwali enquiry",
        email: "jane@example.com",
      });
      const consent = await prisma.emailConsent.findUnique({
        where: {
          organizationId_emailNormalized: {
            organizationId: organization.id,
            emailNormalized: "jane@example.com",
          },
        },
      });
      expect(consent?.status).toBe("PENDING");
      const audience = await queryCampaignAudience(organization.id, "UTC", {
        mode: "ALL",
        sourceIds: [],
        stages: [],
        leadIds: [],
      });
      expect(audience).toMatchObject({
        matching: 1,
        eligible: 0,
        suppressed: 1,
      });
      await prisma.leadForm.update({
        where: { id: form.id },
        data: { status: "PAUSED" },
      });
      const paused = await POST(request("other@example.com"), {
        params: Promise.resolve({ formId: form.id }),
      });
      expect(paused.status).toBe(404);
      expect(await archiveLeadForm(organization.id, form.id)).toBe(true);
      expect(await archiveLeadForm(organization.id, form.id)).toBe(false);
      const archived = await prisma.leadForm.findUniqueOrThrow({
        where: { id: form.id },
        include: { source: true, submissions: true },
      });
      expect(archived.deletedAt).toBeInstanceOf(Date);
      expect(archived.source.active).toBe(false);
      expect(archived.submissions).toHaveLength(1);
      const afterDelete = await POST(request("new@example.com"), {
        params: Promise.resolve({ formId: form.id }),
      });
      expect(afterDelete.status).toBe(404);
      expect(await prisma.lead.count({ where: { sourceId: source.id } })).toBe(
        1,
      );
    } finally {
      await prisma.leadFormSubmission.deleteMany({
        where: { form: { organizationId: organization.id } },
      });
      await prisma.lead.deleteMany({
        where: { organizationId: organization.id },
      });
      await prisma.leadForm.deleteMany({
        where: { organizationId: organization.id },
      });
      await prisma.leadSource.deleteMany({
        where: { organizationId: organization.id },
      });
      await prisma.organization.delete({ where: { id: organization.id } });
    }
  }, 120_000);
});
