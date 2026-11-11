import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { escapeHtml } from "@/lib/html"
import {
  PayloadTooLargeError,
  hasTrustedMutationOrigin,
  isSafeExternalHttpUrl,
  readRequestText,
} from "@/lib/request-security"

describe("browser mutation origin checks", () => {
  it("allows safe reads and same-origin writes", () => {
    expect(hasTrustedMutationOrigin(new Request("https://crm.example.com/dashboard", { method: "GET" }))).toBe(true)
    expect(hasTrustedMutationOrigin(new Request("https://crm.example.com/dashboard", {
      method: "POST",
      headers: { origin: "https://crm.example.com" },
    }))).toBe(true)
    expect(hasTrustedMutationOrigin(new Request("http://localhost:3000/dashboard", {
      method: "POST",
      headers: { origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" },
    }))).toBe(true)
  })

  it("rejects missing, malformed and cross-site origins", () => {
    expect(hasTrustedMutationOrigin(new Request("https://crm.example.com/dashboard", { method: "POST" }))).toBe(false)
    expect(hasTrustedMutationOrigin(new Request("https://crm.example.com/dashboard", {
      method: "POST",
      headers: { origin: "https://attacker.example" },
    }))).toBe(false)
    expect(hasTrustedMutationOrigin(new Request("https://crm.example.com/dashboard", {
      method: "POST",
      headers: { origin: "not a url" },
    }))).toBe(false)
  })
})

describe("bounded request bodies", () => {
  it("reads a request below the byte limit", async () => {
    const request = new Request("https://crm.example.com/api", { method: "POST", body: "hello" })
    await expect(readRequestText(request, 5)).resolves.toBe("hello")
  })

  it("rejects declared and streamed oversized payloads", async () => {
    const declared = new Request("https://crm.example.com/api", {
      method: "POST",
      headers: { "content-length": "100" },
      body: "small",
    })
    await expect(readRequestText(declared, 10)).rejects.toBeInstanceOf(PayloadTooLargeError)

    const streamed = new Request("https://crm.example.com/api", { method: "POST", body: "01234567890" })
    await expect(readRequestText(streamed, 10)).rejects.toBeInstanceOf(PayloadTooLargeError)
  })
})

describe("injection-resistant output and links", () => {
  it("escapes HTML control characters in email templates", () => {
    expect(escapeHtml(`<img src=x onerror="alert('xss')">`)).toBe(
      "&lt;img src=x onerror=&quot;alert(&#039;xss&#039;)&quot;&gt;",
    )
  })

  it("relies on React text rendering without creating executable markup", () => {
    const payload = `<img src=x onerror="alert('xss')">`
    const markup = renderToStaticMarkup(createElement("div", null, payload))
    expect(markup).toContain("&lt;img")
    expect(markup).not.toContain("<img")
  })

  it("accepts web meeting URLs and rejects executable schemes", () => {
    expect(isSafeExternalHttpUrl("https://meet.example.com/room")).toBe(true)
    expect(isSafeExternalHttpUrl("http://localhost:3000/test")).toBe(true)
    expect(isSafeExternalHttpUrl("javascript:alert(1)")).toBe(false)
    expect(isSafeExternalHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false)
    expect(isSafeExternalHttpUrl("not-a-url")).toBe(false)
  })
})
