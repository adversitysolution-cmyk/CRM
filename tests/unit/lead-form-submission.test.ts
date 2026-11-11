import { describe, expect, it } from "vitest";
import { defaultLeadFormDefinition } from "@/lib/lead-form-definition";
import { validateLeadFormAnswers } from "@/lib/lead-form-submission";

const definition = defaultLeadFormDefinition("LEAD_CAPTURE", "Acme");

describe("public lead form validation", () => {
  it("normalizes email and keeps the mapped answers", () => {
    const result = validateLeadFormAnswers(definition, {
      name: "  Jane Doe  ",
      email: "  Jane@Example.COM ",
      phone: "+91 98765 43210",
      privacyAccepted: true,
    });
    expect(result).toMatchObject({
      ok: true,
      value: {
        emailNormalized: "jane@example.com",
        name: "Jane Doe",
        phone: "+919876543210",
      },
    });
  });

  it("rejects malformed email, unknown fields, and missing required answers", () => {
    expect(
      validateLeadFormAnswers(definition, { name: "Jane", email: "bad-email" }),
    ).toMatchObject({ ok: false, field: "email" });
    expect(
      validateLeadFormAnswers(definition, {
        name: "Jane",
        email: "jane@example.com",
        admin: "true",
      }),
    ).toMatchObject({ ok: false, field: "" });
    expect(
      validateLeadFormAnswers(definition, { email: "jane@example.com" }),
    ).toMatchObject({ ok: false, field: "name" });
  });

  it("requires explicit consent on an email sign-up", () => {
    const signup = defaultLeadFormDefinition("SIGNUP", "Acme");
    expect(
      validateLeadFormAnswers(signup, {
        name: "Jane",
        email: "jane@example.com",
      }),
    ).toMatchObject({ ok: false, field: "consent" });
    expect(
      validateLeadFormAnswers(signup, {
        name: "Jane",
        email: "jane@example.com",
        consent: true,
        privacyAccepted: true,
      }),
    ).toMatchObject({ ok: true });
  });

  it("requires a separate privacy acknowledgement when enabled", () => {
    expect(
      validateLeadFormAnswers(definition, {
        name: "Jane",
        email: "jane@example.com",
      }),
    ).toMatchObject({ ok: false, field: "privacyAccepted" });
  });
});
