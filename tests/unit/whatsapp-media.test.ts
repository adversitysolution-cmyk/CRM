import { afterEach, describe, expect, it, vi } from "vitest"
import { sendMedia, uploadMedia } from "@/lib/whatsapp/client"

afterEach(() => vi.unstubAllGlobals())

describe("sending a file on WhatsApp", () => {
  it("uploads the file to Meta as a form and returns its id", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "MEDIA1" }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    const result = await uploadMedia("TOKEN", "PN123", { bytes: Buffer.from("%PDF-1.4 test"), mime: "application/pdf", fileName: "Price list.pdf" })
    expect(result).toEqual({ ok: true, data: { id: "MEDIA1" } })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain("/PN123/media")
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer TOKEN")
    const form = init.body as FormData
    expect(form.get("messaging_product")).toBe("whatsapp")
    expect(form.get("type")).toBe("application/pdf")
    expect((form.get("file") as File).name).toBe("Price list.pdf")
  })

  it("sends a document by its id, with a caption and a file name", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.X" }] }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    const result = await sendMedia("TOKEN", "PN123", "919876543210", { type: "document", id: "MEDIA1", caption: "Our price list", fileName: "Price list.pdf" })
    expect(result.ok).toBe(true)
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body).toEqual({ messaging_product: "whatsapp", to: "919876543210", type: "document", document: { id: "MEDIA1", caption: "Our price list", filename: "Price list.pdf" } })
  })

  it("sends a photo without a file name", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.Y" }] }), { status: 200 }))
    vi.stubGlobal("fetch", fetchMock)
    await sendMedia("TOKEN", "PN123", "919876543210", { type: "image", id: "MEDIA2", fileName: "ignored.png" })
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.image).toEqual({ id: "MEDIA2" })
    expect(body.type).toBe("image")
  })

  it("explains a refusal from Meta in plain words", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { code: 131053, message: "Media upload error" } }), { status: 400 })))
    const result = await uploadMedia("TOKEN", "PN123", { bytes: Buffer.from("x"), mime: "application/pdf", fileName: "a.pdf" })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.info.message.length).toBeGreaterThan(10)
  })
})
