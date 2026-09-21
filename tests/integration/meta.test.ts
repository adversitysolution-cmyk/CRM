import { describe, expect, it } from "vitest"
import { createHmac } from "node:crypto"

process.env.META_APP_SECRET ??= "test_secret"

describe("verifyMetaSignature", () => {
  it("accepts a correctly signed body", async () => {
    const { verifyMetaSignature } = await import("@/lib/meta")
    const body = JSON.stringify({ hello: "world" })
    const signature = "sha256=" + createHmac("sha256", "test_secret").update(body).digest("hex")
    expect(verifyMetaSignature(body, signature)).toBe(true)
  })

  it("rejects a wrong signature", async () => {
    const { verifyMetaSignature } = await import("@/lib/meta")
    const body = JSON.stringify({ hello: "world" })
    expect(verifyMetaSignature(body, "sha256=deadbeef")).toBe(false)
  })

  it("rejects a missing signature", async () => {
    const { verifyMetaSignature } = await import("@/lib/meta")
    const body = JSON.stringify({ hello: "world" })
    expect(verifyMetaSignature(body, null)).toBe(false)
  })
})

describe("parseMetaLeadgenEvents", () => {
  it("extracts leadgen_id and page_id from a leadgen change", async () => {
    const { parseMetaLeadgenEvents } = await import("@/lib/meta")
    const body = {
      entry: [
        {
          id: "page1",
          changes: [
            {
              field: "leadgen",
              value: { leadgen_id: "L1", page_id: "P1", form_id: "F1" },
            },
          ],
        },
      ],
    }
    const events = parseMetaLeadgenEvents(body)
    expect(events).toEqual([{ leadgenId: "L1", pageId: "P1", formId: "F1", adId: undefined, adgroupId: undefined }])
  })

  it("ignores changes with a different field", async () => {
    const { parseMetaLeadgenEvents } = await import("@/lib/meta")
    const body = {
      entry: [{ changes: [{ field: "other", value: {} }] }],
    }
    expect(parseMetaLeadgenEvents(body)).toEqual([])
  })
})
