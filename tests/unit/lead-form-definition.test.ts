import { describe, expect, it } from "vitest";
import {
  defaultLeadFormDefinition,
  leadFormDefinitionSchema,
  parseLeadFormDefinition,
} from "@/lib/lead-form-definition";

describe("lead form drafts", () => {
  it("starts each form type with a valid required email question", () => {
    for (const kind of ["LEAD_CAPTURE", "SIGNUP", "UNSUBSCRIBE"] as const) {
      const draft = defaultLeadFormDefinition(kind, "Acme");
      expect(leadFormDefinitionSchema.safeParse(draft).success).toBe(true);
      expect(
        draft.fields.filter((field) => field.key === "email" && field.required),
      ).toHaveLength(1);
    }
  });

  it("rejects duplicate field keys and incomplete dropdowns", () => {
    const draft = defaultLeadFormDefinition("LEAD_CAPTURE", "Acme");
    const duplicate = {
      ...draft,
      fields: [
        ...draft.fields,
        { ...draft.fields[0], id: "another", label: "Second name" },
      ],
    };
    expect(leadFormDefinitionSchema.safeParse(duplicate).success).toBe(false);

    const missingChoices = {
      ...draft,
      fields: [
        ...draft.fields,
        {
          id: "region",
          key: "region",
          type: "SELECT",
          label: "Region",
          placeholder: "Choose",
          required: false,
          options: ["Only one"],
        },
      ],
    };
    expect(leadFormDefinitionSchema.safeParse(missingChoices).success).toBe(
      false,
    );
  });

  it("loads existing saved forms with safe layout and privacy defaults", () => {
    const current = defaultLeadFormDefinition("LEAD_CAPTURE", "Acme");
    const legacy = { ...current } as Record<string, unknown>;
    for (const key of [
      "contentText",
      "inlineImageAlt",
      "inlineImageCaption",
      "layout",
      "privacy",
      "spamProtection",
    ])
      delete legacy[key];
    const parsed = parseLeadFormDefinition(legacy, "LEAD_CAPTURE", "Acme");
    expect(parsed.title).toBe(current.title);
    expect(parsed.layout.logoAlign).toBe("LEFT");
    expect(parsed.privacy.enabled).toBe(false);
    expect(parsed.spamProtection).toBe("STANDARD");
  });
});
