import { describe, expect, it } from "vitest"
import {
  buildSendComponents,
  categoryFromMeta,
  cleanValue,
  contentFromMeta,
  unsupportedReason,
  defaultValue,
  firstNameOf,
  renderBody,
  statusFromMeta,
  templateNameFromTitle,
  toMetaTemplate,
  validateTemplateDraft,
  variableIndexes,
  type TemplateDraft,
} from "@/lib/whatsapp/templates"

const draft = (over: Partial<TemplateDraft["content"]> = {}, top: Partial<Omit<TemplateDraft, "content">> = {}): TemplateDraft => ({
  name: "stock_back", language: "en_US", category: "UTILITY",
  content: { header: null, body: "Hi {{1}}, the {{2}} you asked about is back in stock at {{3}}.", variables: [{ index: 1, label: "Customer name", example: "Asha", source: "FIRST_NAME" }, { index: 2, label: "Product", example: "MacBook Air", source: "NONE" }, { index: 3, label: "Company", example: "Acme", source: "COMPANY" }], footer: null, buttons: [], ...over },
  ...top,
})
const fields = (d: TemplateDraft) => validateTemplateDraft(d).map((issue) => issue.field)

describe("variableIndexes", () => {
  it("finds blanks in order, once each", () => expect(variableIndexes("a {{2}} b {{1}} c {{2}} {{ 3 }}")).toEqual([2, 1, 3]))
  it("finds none in plain text", () => expect(variableIndexes("hello")).toEqual([]))
})

describe("templateNameFromTitle", () => {
  it("makes a name Meta accepts", () => {
    expect(templateNameFromTitle("Order Update — Dispatched!")).toBe("order_update_dispatched")
    expect(templateNameFromTitle("  ___hello  World  ")).toBe("hello_world")
    expect(templateNameFromTitle("!!!")).toBe("")
  })
})

describe("validateTemplateDraft", () => {
  it("accepts a good template", () => expect(validateTemplateDraft(draft())).toEqual([]))
  it("rejects a bad name and an unknown language", () => {
    expect(fields(draft({}, { name: "Bad Name" }))).toContain("name")
    expect(fields(draft({}, { language: "xx" }))).toContain("language")
  })
  it("needs a body that fits", () => {
    expect(fields(draft({ body: "  ", variables: [] }))).toContain("body")
    expect(fields(draft({ body: "x".repeat(1025), variables: [] }))).toContain("body")
  })
  it("wants the blanks numbered in order with none missing", () => {
    expect(fields(draft({ body: "Hello {{1}} and {{3}} bye", variables: [{ index: 1, label: "a", example: "x", source: "NONE" }, { index: 3, label: "b", example: "y", source: "NONE" }] }))).toContain("body")
  })
  it("refuses a blank at the very start or end, or two side by side", () => {
    const one = [{ index: 1, label: "a", example: "x", source: "NONE" as const }, { index: 2, label: "b", example: "y", source: "NONE" as const }]
    expect(fields(draft({ body: "{{1}} is ready for you", variables: one.slice(0, 1) }))).toContain("body")
    expect(fields(draft({ body: "Your order is {{1}}", variables: one.slice(0, 1) }))).toContain("body")
    expect(fields(draft({ body: "Hello {{1}}{{2}} there", variables: one }))).toContain("body")
    expect(fields(draft({ body: "Your order {{1}}.", variables: one.slice(0, 1) }))).not.toContain("body")
  })
  it("needs a one-line example for every blank", () => {
    expect(fields(draft({ variables: [{ index: 1, label: "n", example: "", source: "NONE" }, { index: 2, label: "p", example: "x", source: "NONE" }, { index: 3, label: "c", example: "y", source: "NONE" }] }))).toContain("variables")
    expect(fields(draft({ variables: [{ index: 1, label: "n", example: "two\nlines", source: "NONE" }, { index: 2, label: "p", example: "x", source: "NONE" }, { index: 3, label: "c", example: "y", source: "NONE" }] }))).toContain("variables")
  })
  it("checks the header, footer and buttons", () => {
    expect(fields(draft({ header: "x".repeat(61) }))).toContain("header")
    expect(fields(draft({ header: "Hi {{1}}" }))).toContain("header")
    expect(fields(draft({ footer: "Reply STOP to opt out {{1}}" }))).toContain("footer")
    expect(fields(draft({ buttons: [{ type: "URL", text: "Open", url: "http://insecure.example" }] }))).toContain("buttons")
    expect(fields(draft({ buttons: [{ type: "PHONE_NUMBER", text: "Call", phone: "98765" }] }))).toContain("buttons")
    expect(fields(draft({ buttons: [{ type: "QUICK_REPLY", text: "Yes" }, { type: "QUICK_REPLY", text: "yes" }] }))).toContain("buttons")
    expect(fields(draft({ buttons: Array.from({ length: 4 }, (_, i) => ({ type: "QUICK_REPLY" as const, text: `Option ${i}` })) }))).toContain("buttons")
    expect(validateTemplateDraft(draft({ buttons: [{ type: "URL", text: "Open", url: "https://shop.example/p" }, { type: "QUICK_REPLY", text: "Stop" }] }))).toEqual([])
  })
  it("does not build authentication templates yet", () => expect(fields(draft({}, { category: "AUTHENTICATION" }))).toContain("category"))
})

describe("toMetaTemplate", () => {
  it("sends the body with its examples, and puts quick replies after the call-to-action buttons", () => {
    const request = toMetaTemplate(draft({ header: "Back in stock", footer: "Reply STOP to opt out", buttons: [{ type: "QUICK_REPLY", text: "Tell me more" }, { type: "URL", text: "Shop", url: "https://shop.example" }] }))
    expect(request).toMatchObject({ name: "stock_back", language: "en_US", category: "UTILITY" })
    const [header, body, footer, buttons] = request.components as Record<string, unknown>[]
    expect(header).toEqual({ type: "HEADER", format: "TEXT", text: "Back in stock" })
    expect(body).toMatchObject({ type: "BODY", example: { body_text: [["Asha", "MacBook Air", "Acme"]] } })
    expect(footer).toEqual({ type: "FOOTER", text: "Reply STOP to opt out" })
    expect((buttons as { buttons: { type: string }[] }).buttons.map((b) => b.type)).toEqual(["URL", "QUICK_REPLY"])
  })
  it("has no examples when there are no blanks", () => {
    const request = toMetaTemplate(draft({ body: "Thanks for contacting us.", variables: [] }))
    expect((request.components[0] as Record<string, unknown>).example).toBeUndefined()
  })
})

describe("contentFromMeta", () => {
  it("reads a template made in Meta's dashboard", () => {
    const content = contentFromMeta([
      { type: "HEADER", format: "TEXT", text: "Hello" },
      { type: "BODY", text: "Hi {{1}}, order {{2}} shipped.", example: { body_text: [["Asha", "A12"]] } },
      { type: "FOOTER", text: "Thanks" },
      { type: "BUTTONS", buttons: [{ type: "URL", text: "Track", url: "https://t.example/{{1}}" }, { type: "QUICK_REPLY", text: "Ok" }, { type: "COPY_CODE", text: "x" }] },
    ])
    expect(content.header).toBe("Hello")
    expect(content.variables).toEqual([{ index: 1, label: "Blank 1", example: "Asha", source: "NONE" }, { index: 2, label: "Blank 2", example: "A12", source: "NONE" }])
    expect(content.buttons).toHaveLength(2)
    expect(content.footer).toBe("Thanks")
  })
  it("copes with nothing", () => expect(contentFromMeta(undefined)).toEqual({ header: null, body: "", variables: [], footer: null, buttons: [], unsupported: null }))
})

describe("status and category from Meta", () => {
  it("maps Meta's words", () => {
    expect(statusFromMeta("APPROVED")).toBe("APPROVED")
    expect(statusFromMeta("in_appeal")).toBe("PENDING")
    expect(statusFromMeta("FLAGGED")).toBe("PAUSED")
    expect(statusFromMeta("DISABLED")).toBe("DISABLED")
    expect(statusFromMeta("who knows")).toBeNull()
    expect(categoryFromMeta("utility")).toBe("UTILITY")
    expect(categoryFromMeta("X")).toBeNull()
  })
})

describe("filling and sending", () => {
  const content = draft().content
  it("pre-fills the blanks it knows", () => {
    expect(defaultValue(content.variables[0], { firstName: "Asha", company: "Acme" })).toBe("Asha")
    expect(defaultValue(content.variables[2], { firstName: null, company: "Acme" })).toBe("Acme")
    expect(defaultValue(content.variables[1], { firstName: "Asha", company: "Acme" })).toBe("")
    expect(firstNameOf("  Asha Kumar ")).toBe("Asha")
    expect(firstNameOf(null)).toBeNull()
  })
  it("shows the message with blanks filled, and leaves empty ones visible", () => {
    expect(renderBody(content, { 1: "Asha", 2: "MacBook", 3: "Acme" })).toBe("Hi Asha, the MacBook you asked about is back in stock at Acme.")
    expect(renderBody(content, { 1: "Asha" })).toContain("{{2}}")
  })
  it("builds the send request, cleaning line breaks out of values", () => {
    expect(cleanValue("a\nb\t c  d")).toBe("a b c d")
    expect(buildSendComponents(content, { 1: "Asha", 2: "Mac\nBook", 3: "Acme" })).toEqual({ ok: true, components: [{ type: "body", parameters: [{ type: "text", text: "Asha" }, { type: "text", text: "Mac Book" }, { type: "text", text: "Acme" }] }] })
  })
  it("refuses to send with an empty blank, naming it", () => {
    expect(buildSendComponents(content, { 1: "Asha", 3: "Acme" })).toEqual({ ok: false, message: "Fill in Product." })
  })
  it("needs no components for a template without blanks", () => expect(buildSendComponents({ ...content, body: "Thanks for writing to us.", variables: [] }, {})).toEqual({ ok: true, components: [] }))
})

describe("unsupportedReason", () => {
  it("accepts plain templates with text heading and simple buttons", () => {
    expect(unsupportedReason([{ type: "HEADER", format: "TEXT", text: "Hi" }, { type: "BODY", text: "Hello {{1}}, thanks." }, { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Ok" }, { type: "URL", text: "Open", url: "https://a.example" }, { type: "PHONE_NUMBER", text: "Call", phone_number: "+911234567890" }] }])).toBeNull()
  })
  it("flags what LeadHub cannot send yet", () => {
    expect(unsupportedReason([{ type: "HEADER", format: "IMAGE" }])).toMatch(/image heading/)
    expect(unsupportedReason([{ type: "CAROUSEL" }])).toMatch(/carousel/)
    expect(unsupportedReason([{ type: "BODY", text: "Hi {{first_name}}" }])).toMatch(/named blanks/)
    expect(unsupportedReason([{ type: "BUTTONS", buttons: [{ type: "COPY_CODE", text: "Copy" }] }])).toMatch(/copy code button/)
    expect(unsupportedReason([{ type: "BUTTONS", buttons: [{ type: "URL", text: "Track", url: "https://t.example/{{1}}" }] }])).toMatch(/blank in the address/)
  })
  it("carries the reason onto an imported template", () => {
    expect(contentFromMeta([{ type: "HEADER", format: "VIDEO" }, { type: "BODY", text: "Watch this" }]).unsupported).toMatch(/video heading/)
    expect(contentFromMeta([{ type: "BODY", text: "Plain" }]).unsupported).toBeNull()
  })
})
