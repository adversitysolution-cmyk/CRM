import { z } from "zod";

export const leadFormKindSchema = z.enum([
  "LEAD_CAPTURE",
  "SIGNUP",
  "UNSUBSCRIBE",
]);
export type LeadFormKind = z.infer<typeof leadFormKindSchema>;

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
/** "Show this question only when [another question] is [answer]". The other question must come earlier in the form. */
const showWhen = z.object({
  fieldKey: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  operator: z.enum(["EQUALS", "NOT_EQUALS"]),
  value: z.string().trim().min(1).max(80),
});
export type FieldCondition = z.infer<typeof showWhen>;

const field = z.object({
  id: z.string().min(1).max(60),
  key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  type: z.enum(["TEXT", "EMAIL", "PHONE", "TEXTAREA", "SELECT", "CHECKBOX"]),
  label: z.string().trim().min(1).max(100),
  placeholder: z.string().max(120),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(80)).max(20),
  showWhen: showWhen.nullable().optional(),
});
export type LeadFormField = z.infer<typeof field>;

export const leadFormDefinitionSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500),
    contentText: z.string().trim().max(1200).default(""),
    inlineImageAlt: z.string().trim().max(160).default(""),
    inlineImageCaption: z.string().trim().max(160).default(""),
    buttonText: z.string().trim().min(1).max(40),
    successMessage: z.string().trim().min(1).max(300),
    fields: z.array(field).min(1).max(20),
    layout: z
      .object({
        logoAlign: z.enum(["LEFT", "CENTER", "RIGHT"]),
        headingAlign: z.enum(["LEFT", "CENTER"]),
        buttonAlign: z.enum(["LEFT", "CENTER", "FULL"]),
      })
      .default({
        logoAlign: "LEFT",
        headingAlign: "LEFT",
        buttonAlign: "LEFT",
      }),
    privacy: z
      .object({
        enabled: z.boolean(),
        label: z.string().trim().min(1).max(200),
        policyUrl: z.string().trim().max(500),
      })
      .default({
        enabled: false,
        label: "I understand how my information will be used. Read the",
        policyUrl: "",
      }),
    spamProtection: z.enum(["STANDARD", "TURNSTILE"]).default("STANDARD"),
    theme: z.object({
      background: color,
      surface: color,
      accent: color,
      text: color,
      radius: z.enum(["SOFT", "ROUNDED", "SQUARE"]),
    }),
  })
  .superRefine((value, context) => {
    const ids = new Set<string>();
    const keys = new Set<string>();
    for (const [index, item] of value.fields.entries()) {
      if (ids.has(item.id) || keys.has(item.key))
        context.addIssue({
          code: "custom",
          path: ["fields", index],
          message: "Each field needs a unique ID and key",
        });
      ids.add(item.id);
      keys.add(item.key);
      if (item.showWhen) {
        const sourceIndex = value.fields.findIndex((other) => other.key === item.showWhen!.fieldKey);
        const source = value.fields[sourceIndex];
        const problem =
          item.key === "email" || item.key === "consent"
            ? "This question must always be shown"
            : sourceIndex < 0 || sourceIndex >= index
              ? "A follow-up question must come after the question it depends on"
              : source.type !== "SELECT" && source.type !== "CHECKBOX"
                ? "Follow-ups can depend on a Dropdown, Yes / No or Checkbox question"
                : source.type === "SELECT" && !source.options.includes(item.showWhen.value)
                  ? "Choose one of the answers the question really offers"
                  : source.type === "CHECKBOX" && item.showWhen.value !== "true" && item.showWhen.value !== "false"
                    ? "Choose Yes or No"
                    : null;
        if (problem) context.addIssue({ code: "custom", path: ["fields", index, "showWhen"], message: problem });
      }
      if (item.type === "SELECT" && item.options.length < 2)
        context.addIssue({
          code: "custom",
          path: ["fields", index, "options"],
          message: "Add at least two choices",
        });
    }
    if (
      !value.fields.some(
        (item) =>
          item.key === "email" && item.type === "EMAIL" && item.required,
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["fields"],
        message: "A required email field is needed",
      });
    }
  });

export type LeadFormDefinition = z.infer<typeof leadFormDefinitionSchema>;

/**
 * Which questions a person should see, given what they have answered so far. A follow-up appears only when
 * the question it depends on is itself visible and has the chosen answer. The same rule runs in the browser
 * and on the server, so a hidden question can never block or sneak into a submission.
 */
export function visibleFieldKeys(fields: LeadFormField[], answers: Record<string, unknown>): Set<string> {
  const visible = new Set<string>();
  for (const item of fields) {
    const condition = item.showWhen;
    if (!condition) {
      visible.add(item.key);
      continue;
    }
    if (!visible.has(condition.fieldKey)) continue;
    const source = fields.find((other) => other.key === condition.fieldKey);
    const raw = answers[condition.fieldKey];
    const answered = source?.type === "CHECKBOX" ? true : typeof raw === "string" && raw.trim() !== "";
    const current = source?.type === "CHECKBOX" ? String(raw === true) : typeof raw === "string" ? raw.trim() : "";
    const matches = current === condition.value;
    if (condition.operator === "EQUALS" ? matches : answered && !matches) visible.add(item.key);
  }
  return visible;
}

export function defaultLeadFormDefinition(
  kind: LeadFormKind,
  organizationName: string,
): LeadFormDefinition {
  const email: LeadFormField = {
    id: "email",
    key: "email",
    type: "EMAIL",
    label: "Email address",
    placeholder: "you@example.com",
    required: true,
    options: [],
  };
  const name: LeadFormField = {
    id: "name",
    key: "name",
    type: "TEXT",
    label: "Full name",
    placeholder: "Your name",
    required: kind === "LEAD_CAPTURE",
    options: [],
  };
  const phone: LeadFormField = {
    id: "phone",
    key: "phone",
    type: "PHONE",
    label: "Phone number",
    placeholder: "Your phone number",
    required: false,
    options: [],
  };
  const consent: LeadFormField = {
    id: "consent",
    key: "consent",
    type: "CHECKBOX",
    label: `I agree to receive marketing emails from ${organizationName}`.slice(
      0,
      100,
    ),
    placeholder: "",
    required: true,
    options: [],
  };
  return {
    title:
      kind === "UNSUBSCRIBE"
        ? "Unsubscribe from emails"
        : kind === "SIGNUP"
          ? `Stay in touch with ${organizationName}`
          : `Get in touch with ${organizationName}`,
    description:
      kind === "UNSUBSCRIBE"
        ? "Enter your email address to stop receiving marketing emails."
        : kind === "SIGNUP"
          ? "Sign up to hear our latest news and offers."
          : "Tell us a little about yourself and we’ll be in touch.",
    contentText: "",
    inlineImageAlt: "",
    inlineImageCaption: "",
    buttonText:
      kind === "UNSUBSCRIBE"
        ? "Unsubscribe"
        : kind === "SIGNUP"
          ? "Sign up"
          : "Send enquiry",
    successMessage:
      kind === "UNSUBSCRIBE"
        ? "Check your email to confirm your request."
        : kind === "SIGNUP"
          ? "Thanks for signing up. Check your email for the next step."
          : "Thanks. We’ve received your enquiry.",
    fields:
      kind === "UNSUBSCRIBE"
        ? [email]
        : kind === "SIGNUP"
          ? [name, email, consent]
          : [name, email, phone],
    layout: { logoAlign: "LEFT", headingAlign: "LEFT", buttonAlign: "LEFT" },
    privacy: {
      enabled: kind !== "UNSUBSCRIBE",
      label: "I understand how my information will be used. Read the",
      policyUrl: "",
    },
    spamProtection: "STANDARD",
    theme: {
      background: "#EEF2FF",
      surface: "#FFFFFF",
      accent: "#1212C8",
      text: "#0B1020",
      radius: "ROUNDED",
    },
  };
}

export function parseLeadFormDefinition(
  value: unknown,
  kind: LeadFormKind,
  organizationName: string,
): LeadFormDefinition {
  const result = leadFormDefinitionSchema.safeParse(value);
  return result.success
    ? result.data
    : defaultLeadFormDefinition(kind, organizationName);
}

/**
 * The starting form for one whose answers go to the Interested list instead of Leads: it asks what they are looking for, and carries the
 * tick that lets us email them (the Interested list never emails anyone who has not ticked it).
 */
export function interestedFormDefinition(base: LeadFormDefinition, organizationName: string): LeadFormDefinition {
  const consent: LeadFormField = {
    id: "consent",
    key: "consent",
    type: "CHECKBOX",
    label: "Email me about this request, including when it becomes available",
    placeholder: "",
    required: true,
    options: [],
  };
  return {
    ...base,
    title: "What are you looking for?",
    description: `Tell us what you need and we will check straight away if ${organizationName} has it.`,
    buttonText: "Check if you have it",
    successMessage: "Thank you. We have noted your request.",
    fields: [...base.fields.filter((item) => item.key !== "consent"), consent],
  };
}
