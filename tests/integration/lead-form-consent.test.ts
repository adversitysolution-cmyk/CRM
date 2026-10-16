import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { defaultLeadFormDefinition } from "@/lib/lead-form-definition";
import { POST as submit } from "@/app/api/forms/[formId]/submit/route";
import {
  GET as showConfirmation,
  POST as confirm,
} from "@/app/api/forms/confirm/[submissionId]/route";
import { archiveLeadForm } from "@/lib/lead-form-lifecycle";

const { messages } = vi.hoisted(() => ({ messages: [] as string[] }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/mailer", () => ({
  sendMail: async ({ text }: { text: string }) => {
    messages.push(text);
    return { ok: true };
  },
}));

describe("email preference forms", () => {
  it("confirms a sign-up into its source and honors a confirmed unsubscribe", async () => {
    const marker = `consent-form-${Date.now()}`;
    const organization = await prisma.organization.create({
      data: { name: marker, companyType: "Software" },
    });
    try {
      const forms = [];
      for (const kind of ["SIGNUP", "UNSUBSCRIBE"] as const) {
        const source = await prisma.leadSource.create({
          data: {
            organizationId: organization.id,
            name: `${kind} source`,
            type: "FORM",
            token: `${marker}-${kind}`,
          },
        });
        forms.push(
          await prisma.leadForm.create({
            data: {
              organizationId: organization.id,
              sourceId: source.id,
              name: `${kind} form`,
              kind,
              status: "PUBLISHED",
              definition: defaultLeadFormDefinition(kind, marker),
            },
          }),
        );
      }
      const [signup, unsubscribe] = forms;
      const request = (formId: string, answers: Record<string, unknown>) =>
        new Request(`http://localhost:3000/api/forms/${formId}/submit`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
          },
          body: JSON.stringify({ answers }),
        });
      expect(
        (
          await submit(
            request(signup.id, {
              name: "Jane Doe",
              email: " Jane@Example.com ",
              consent: true,
              privacyAccepted: true,
            }),
            { params: Promise.resolve({ formId: signup.id }) },
          )
        ).status,
      ).toBe(201);
      expect(
        await prisma.lead.count({ where: { organizationId: organization.id } }),
      ).toBe(0);
      const signupUrl = messages.at(-1)?.match(/https?:\/\/\S+/)?.[0];
      expect(signupUrl).toBeTruthy();
      const signupId = new URL(signupUrl!).pathname.split("/").at(-1)!;
      expect(
        (
          await showConfirmation(new Request(signupUrl!), {
            params: Promise.resolve({ submissionId: signupId }),
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await confirm(new Request(signupUrl!, { method: "POST" }), {
            params: Promise.resolve({ submissionId: signupId }),
          })
        ).status,
      ).toBe(200);
      expect(
        await prisma.lead.count({
          where: { organizationId: organization.id, sourceId: signup.sourceId },
        }),
      ).toBe(1);
      expect(
        (
          await submit(
            request(signup.id, {
              name: "Jane Doe",
              email: "jane@example.com",
              consent: true,
              privacyAccepted: true,
            }),
            { params: Promise.resolve({ formId: signup.id }) },
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await submit(request(unsubscribe.id, { email: "jane@example.com" }), {
            params: Promise.resolve({ formId: unsubscribe.id }),
          })
        ).status,
      ).toBe(201);
      const unsubscribeUrl = messages.at(-1)?.match(/https?:\/\/\S+/)?.[0];
      const unsubscribeId = new URL(unsubscribeUrl!).pathname
        .split("/")
        .at(-1)!;
      expect(
        (
          await confirm(new Request(unsubscribeUrl!, { method: "POST" }), {
            params: Promise.resolve({ submissionId: unsubscribeId }),
          })
        ).status,
      ).toBe(200);
      expect(
        await prisma.emailConsent.findUnique({
          where: {
            organizationId_emailNormalized: {
              organizationId: organization.id,
              emailNormalized: "jane@example.com",
            },
          },
          select: { status: true },
        }),
      ).toMatchObject({ status: "UNSUBSCRIBED" });
      expect(
        await prisma.campaignSuppression.count({
          where: {
            organizationId: organization.id,
            emailNormalized: "jane@example.com",
          },
        }),
      ).toBe(1);
      expect(
        await prisma.lead.count({ where: { organizationId: organization.id } }),
      ).toBe(1);
      expect(
        (
          await submit(
            request(signup.id, {
              name: "Jane Doe",
              email: "jane@example.com",
              consent: true,
              privacyAccepted: true,
            }),
            { params: Promise.resolve({ formId: signup.id }) },
          )
        ).status,
      ).toBe(201);
      expect(
        (
          await showConfirmation(new Request(signupUrl!), {
            params: Promise.resolve({ submissionId: signupId }),
          })
        ).status,
      ).toBe(404);
      const renewedUrl = messages.at(-1)?.match(/https?:\/\/\S+/)?.[0];
      expect(
        (
          await confirm(new Request(renewedUrl!, { method: "POST" }), {
            params: Promise.resolve({ submissionId: signupId }),
          })
        ).status,
      ).toBe(200);
      expect(
        await prisma.lead.count({ where: { organizationId: organization.id } }),
      ).toBe(1);
      expect(
        await prisma.campaignSuppression.count({
          where: { organizationId: organization.id },
        }),
      ).toBe(0);
      expect(
        await prisma.emailConsent.findUnique({
          where: {
            organizationId_emailNormalized: {
              organizationId: organization.id,
              emailNormalized: "jane@example.com",
            },
          },
          select: { status: true },
        }),
      ).toMatchObject({ status: "SUBSCRIBED" });
      expect(
        (
          await submit(
            request(signup.id, {
              name: "Other Person",
              email: "other@example.com",
              consent: true,
              privacyAccepted: true,
            }),
            { params: Promise.resolve({ formId: signup.id }) },
          )
        ).status,
      ).toBe(201);
      const pendingUrl = messages.at(-1)?.match(/https?:\/\/\S+/)?.[0];
      const pendingId = new URL(pendingUrl!).pathname.split("/").at(-1)!;
      expect(await archiveLeadForm(organization.id, signup.id)).toBe(true);
      expect(
        (
          await showConfirmation(new Request(pendingUrl!), {
            params: Promise.resolve({ submissionId: pendingId }),
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await confirm(new Request(pendingUrl!, { method: "POST" }), {
            params: Promise.resolve({ submissionId: pendingId }),
          })
        ).status,
      ).toBe(404);
      expect(
        await prisma.lead.count({
          where: {
            organizationId: organization.id,
            email: "other@example.com",
          },
        }),
      ).toBe(0);
    } finally {
      await prisma.leadFormSubmission.deleteMany({
        where: { form: { organizationId: organization.id } },
      });
      await prisma.campaignSuppression.deleteMany({
        where: { organizationId: organization.id },
      });
      await prisma.emailConsent.deleteMany({
        where: { organizationId: organization.id },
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
  }, 240_000);
});
