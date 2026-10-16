import { visibleFieldKeys, type LeadFormDefinition } from "@/lib/lead-form-definition";

export type ValidatedFormAnswers = {
  emailNormalized: string;
  name: string | null;
  phone: string | null;
  answers: Record<string, string | boolean>;
  leadData: Record<string, string>;
};

const emailPattern = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@]{2,}$/;
const phonePattern = /^\+?[0-9\s().-]{7,25}$/;

/** Validate against the saved form, never against field metadata supplied by a browser. */
export function validateLeadFormAnswers(
  definition: LeadFormDefinition,
  input: unknown,
):
  | { ok: true; value: ValidatedFormAnswers }
  | { ok: false; field: string; message: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      ok: false,
      field: "",
      message: "Check your answers and try again.",
    };
  }
  const raw = input as Record<string, unknown>;
  const allowed = new Set(definition.fields.map((field) => field.key));
  if (definition.privacy.enabled) allowed.add("privacyAccepted");
  if (Object.keys(raw).some((key) => !allowed.has(key))) {
    return {
      ok: false,
      field: "",
      message: "The form has changed. Refresh and try again.",
    };
  }
  const answers: Record<string, string | boolean> = {};
  const leadData: Record<string, string> = {};
  // Questions the person was never shown (their follow-up condition is not met) are neither required nor kept.
  const visible = visibleFieldKeys(definition.fields, raw);
  for (const field of definition.fields) {
    if (!visible.has(field.key)) continue;
    const value = raw[field.key];
    if (field.type === "CHECKBOX") {
      if (value !== true && value !== false && value !== undefined) {
        return {
          ok: false,
          field: field.key,
          message: `Check ${field.label}.`,
        };
      }
      if (field.required && value !== true) {
        return {
          ok: false,
          field: field.key,
          message: `${field.label} is required.`,
        };
      }
      answers[field.key] = value === true;
      leadData[field.key] = String(value === true);
      continue;
    }
    if (typeof value !== "string") {
      if (field.required)
        return {
          ok: false,
          field: field.key,
          message: `${field.label} is required.`,
        };
      continue;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      if (field.required)
        return {
          ok: false,
          field: field.key,
          message: `${field.label} is required.`,
        };
      continue;
    }
    if (trimmed.length > (field.type === "TEXTAREA" ? 2000 : 250)) {
      return {
        ok: false,
        field: field.key,
        message: `${field.label} is too long.`,
      };
    }
    if (
      field.type === "EMAIL" &&
      (trimmed.length > 254 || !emailPattern.test(trimmed))
    ) {
      return {
        ok: false,
        field: field.key,
        message: "Enter a valid email address.",
      };
    }
    if (
      field.type === "PHONE" &&
      (!phonePattern.test(trimmed) || trimmed.replace(/\D/g, "").length < 7)
    ) {
      return {
        ok: false,
        field: field.key,
        message: "Enter a valid phone number.",
      };
    }
    if (field.type === "SELECT" && !field.options.includes(trimmed)) {
      return {
        ok: false,
        field: field.key,
        message: `Choose a valid ${field.label.toLowerCase()}.`,
      };
    }
    answers[field.key] = trimmed;
    if (field.key !== "email" && field.key !== "name" && field.key !== "phone")
      leadData[field.key] = trimmed;
  }
  if (definition.privacy.enabled) {
    if (raw.privacyAccepted !== true)
      return {
        ok: false,
        field: "privacyAccepted",
        message: "Please acknowledge the privacy notice before submitting.",
      };
    answers.privacyAccepted = true;
    answers.privacyNoticeUrl = definition.privacy.policyUrl;
  }
  const email = answers.email;
  if (typeof email !== "string")
    return {
      ok: false,
      field: "email",
      message: "Enter a valid email address.",
    };
  return {
    ok: true,
    value: {
      emailNormalized: email.toLowerCase(),
      name: typeof answers.name === "string" ? answers.name : null,
      phone:
        typeof answers.phone === "string"
          ? answers.phone.replace(/[\s().-]/g, "")
          : null,
      answers,
      leadData,
    },
  };
}
