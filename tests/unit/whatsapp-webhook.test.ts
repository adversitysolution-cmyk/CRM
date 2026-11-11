import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"
import { checkVerifyHandshake, nextMessageStatus, parseWebhook, parseWebhookBody, verifyWebhookSignature } from "@/lib/whatsapp/webhook"
import { describeWhatsAppError } from "@/lib/whatsapp/errors"
import { fromWaId, isE164, toWaId } from "@/lib/whatsapp/phone"
import { windowOpen } from "@/lib/whatsapp/window"

const secret = "test-app-secret"
const sign = (body: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`

describe("verifyWebhookSignature", () => {
  const body = JSON.stringify({ hello: "world" })
  it("accepts the right signature", () => expect(verifyWebhookSignature(body, sign(body), secret)).toBe(true))
  it("rejects a changed body, a wrong secret and a missing header", () => {
    expect(verifyWebhookSignature(body + " ", sign(body), secret)).toBe(false)
    expect(verifyWebhookSignature(body, sign(body), "other-secret")).toBe(false)
    expect(verifyWebhookSignature(body, null, secret)).toBe(false)
    expect(verifyWebhookSignature(body, "sha256=abc", secret)).toBe(false)
    expect(verifyWebhookSignature(body, "md5=abc", secret)).toBe(false)
  })
  it("never accepts anything when no secret is configured", () => expect(verifyWebhookSignature(body, sign(body), "")).toBe(false))
})

describe("checkVerifyHandshake", () => {
  const params = (token: string, mode = "subscribe") => new URLSearchParams({ "hub.mode": mode, "hub.verify_token": token, "hub.challenge": "12345" })
  it("echoes the challenge for the right token", () => expect(checkVerifyHandshake(params("secret-token"), "secret-token")).toEqual({ ok: true, challenge: "12345" }))
  it("refuses a wrong token, a wrong mode, and an unset token", () => {
    expect(checkVerifyHandshake(params("nope"), "secret-token").ok).toBe(false)
    expect(checkVerifyHandshake(params("secret-token", "other"), "secret-token").ok).toBe(false)
    expect(checkVerifyHandshake(params(""), "").ok).toBe(false)
  })
})

const inbound = {
  object: "whatsapp_business_account",
  entry: [{ id: "WABA1", changes: [{ field: "messages", value: {
    messaging_product: "whatsapp",
    metadata: { display_phone_number: "15556766787", phone_number_id: "PNID1" },
    contacts: [{ profile: { name: "Vijeth" }, wa_id: "916360457358" }],
    messages: [
      { from: "916360457358", id: "wamid.A", timestamp: "1760000000", type: "text", text: { body: "Hi there" } },
      { from: "916360457358", id: "wamid.B", timestamp: "1760000001", type: "image", image: { id: "MEDIA1", mime_type: "image/jpeg", caption: "look" } },
      { from: "916360457358", id: "wamid.C", timestamp: "1760000002", type: "interactive", interactive: { button_reply: { id: "b1", title: "Yes please" } } },
      { from: "916360457358", id: "wamid.D", timestamp: "1760000003", type: "reaction", reaction: { emoji: "👍", message_id: "x" } },
      { from: "916360457358", id: "wamid.E", timestamp: "1760000004", type: "weird" },
    ],
  } }] }],
}

describe("parseWebhook messages", () => {
  const parsed = parseWebhook(inbound)
  it("reads each kind of message", () => {
    expect(parsed.messages.map((m) => [m.kind, m.body])).toEqual([["TEXT", "Hi there"], ["IMAGE", "look"], ["INTERACTIVE", "Yes please"], ["REACTION", "👍"], ["UNSUPPORTED", null]])
  })
  it("adds the plus to the number, the profile name and the time", () => {
    expect(parsed.messages[0]).toMatchObject({ from: "+916360457358", profileName: "Vijeth", phoneNumberId: "PNID1", waMessageId: "wamid.A" })
    expect(parsed.messages[0].at.getTime()).toBe(1_760_000_000_000)
    expect(parsed.messages[1].mediaId).toBe("MEDIA1")
  })
})

describe("parseWebhook statuses", () => {
  const body = { object: "whatsapp_business_account", entry: [{ id: "W", changes: [{ field: "messages", value: { metadata: { phone_number_id: "PNID1" }, statuses: [
    { id: "wamid.X", status: "delivered", timestamp: "1760000100", recipient_id: "916360457358", pricing: { billable: true, category: "utility", pricing_model: "PMP" } },
    { id: "wamid.Y", status: "failed", timestamp: "1760000101", recipient_id: "919999999999", errors: [{ code: 131026, title: "Message undeliverable", error_data: { details: "Message undeliverable" } }] },
    { id: "wamid.Z", status: "somethingelse", recipient_id: "1" },
  ] } }] }] }
  const parsed = parseWebhook(body)
  it("reads delivery, price and failure details and skips unknown states", () => {
    expect(parsed.statuses).toHaveLength(2)
    expect(parsed.statuses[0]).toMatchObject({ status: "delivered", pricingCategory: "utility", billable: true, recipient: "+916360457358" })
    expect(parsed.statuses[1].error).toMatchObject({ code: 131026 })
  })
})

describe("parseWebhook robustness", () => {
  it("returns nothing for odd input without throwing", () => {
    for (const input of [null, undefined, "x", 5, [], {}, { object: "page" }, { object: "whatsapp_business_account" }, { object: "whatsapp_business_account", entry: [null, 3, { changes: "x" }] }]) {
      expect(parseWebhook(input)).toEqual({ messages: [], statuses: [], others: [] })
    }
  })
  it("keeps other fields such as template and quality updates", () => {
    const parsed = parseWebhook({ object: "whatsapp_business_account", entry: [{ id: "W1", changes: [{ field: "phone_number_quality_update", value: { display_phone_number: "15556766787", event: "UPGRADE", current_limit: "TIER_1K" } }] }] })
    expect(parsed.others).toEqual([{ field: "phone_number_quality_update", phoneNumberId: null, wabaId: "W1", value: { display_phone_number: "15556766787", event: "UPGRADE", current_limit: "TIER_1K" } }])
  })
})

describe("nextMessageStatus", () => {
  it("only moves forward", () => {
    expect(nextMessageStatus("QUEUED", "sent")).toBe("SENT")
    expect(nextMessageStatus("SENT", "delivered")).toBe("DELIVERED")
    expect(nextMessageStatus("DELIVERED", "read")).toBe("READ")
  })
  it("ignores a late older status", () => {
    expect(nextMessageStatus("READ", "delivered")).toBe("READ")
    expect(nextMessageStatus("DELIVERED", "sent")).toBe("DELIVERED")
  })
  it("lets a failure win except after the message was read", () => {
    expect(nextMessageStatus("SENT", "failed")).toBe("FAILED")
    expect(nextMessageStatus("READ", "failed")).toBe("READ")
  })
})

describe("describeWhatsAppError", () => {
  it("recognises the codes the app acts on", () => {
    expect(describeWhatsAppError(131026).kind).toBe("not_on_whatsapp")
    expect(describeWhatsAppError(131047).kind).toBe("window_closed")
    expect(describeWhatsAppError(131030).kind).toBe("not_allowed")
    expect(describeWhatsAppError(190).kind).toBe("auth")
    expect(describeWhatsAppError(132001).kind).toBe("template")
  })
  it("falls back to Meta's own words for unknown codes", () => expect(describeWhatsAppError(999999, "Something odd").message).toBe("Something odd"))
})

describe("phone helpers", () => {
  it("converts between our format and Meta's", () => {
    expect(toWaId("+916360457358")).toBe("916360457358")
    expect(fromWaId("916360457358")).toBe("+916360457358")
    expect(isE164("+916360457358")).toBe(true)
    expect(isE164("916360457358")).toBe(false)
    expect(isE164("+0123456789")).toBe(false)
  })
})

describe("windowOpen", () => {
  const now = new Date("2026-10-16T12:00:00Z")
  it("is open for 24 hours after the person wrote", () => {
    expect(windowOpen(new Date("2026-10-15T13:00:00Z"), now)).toBe(true)
    expect(windowOpen(new Date("2026-10-15T11:59:00Z"), now)).toBe(false)
    expect(windowOpen(null, now)).toBe(false)
  })
})

describe("parseWebhookBody", () => {
  it("keeps every digit of a template id that is too big for a JavaScript number", () => {
    const raw = '{"value":{"message_template_id":29388787847385517,"new_category":"MARKETING"}}'
    expect(JSON.parse(raw).value.message_template_id).not.toBe("29388787847385517")
    expect(parseWebhookBody(raw)).toEqual({ value: { message_template_id: "29388787847385517", new_category: "MARKETING" } })
  })
  it("leaves everything else alone", () => expect(parseWebhookBody('{"a":1,"id":"x","message_template_id":"123"}')).toEqual({ a: 1, id: "x", message_template_id: "123" }))
})
