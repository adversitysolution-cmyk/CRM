import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { defaultLeadFormDefinition } from "@/lib/lead-form-definition";

describe("lead form foundation", () => {
  it("keeps a form linked to its own filterable source and stores its draft", async () => {
    const marker = `form-foundation-${Date.now()}`;
    await expect(
      prisma.$transaction(
        async (tx) => {
          const organization = await tx.organization.create({
            data: { name: marker, companyType: "Software" },
          });
          const source = await tx.leadSource.create({
            data: {
              organizationId: organization.id,
              name: "Diwali enquiry",
              type: "FORM",
              token: `${marker}-token`,
            },
          });
          const definition = defaultLeadFormDefinition(
            "LEAD_CAPTURE",
            organization.name,
          );
          const form = await tx.leadForm.create({
            data: {
              organizationId: organization.id,
              sourceId: source.id,
              name: "Diwali enquiry",
              kind: "LEAD_CAPTURE",
              definition,
            },
          });
          const found = await tx.leadSource.findFirst({
            where: {
              organizationId: organization.id,
              type: "FORM",
              name: "Diwali enquiry",
            },
            include: { leadForm: true },
          });
          expect(found?.leadForm?.id).toBe(form.id);
          expect(found?.leadForm?.status).toBe("DRAFT");
          expect(found?.leadForm?.definition).toMatchObject({
            title: definition.title,
          });
          throw new Error("ROLLBACK_FORM_TEST");
        },
        { timeout: 30_000 },
      ),
    ).rejects.toThrow("ROLLBACK_FORM_TEST");
    expect(await prisma.organization.count({ where: { name: marker } })).toBe(
      0,
    );
  }, 90_000);
});
