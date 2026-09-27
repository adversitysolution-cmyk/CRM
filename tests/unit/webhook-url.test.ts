import { describe, expect, it } from "vitest"
import { validateWebhookUrl } from "@/lib/webhook-url"

describe("webhook URL security", () => {
  it.each([
    "http://localhost:3000/hook",
    "http://127.0.0.1/hook",
    "http://10.20.30.40/hook",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/hook",
    "https://user:password@example.com/hook",
  ])("rejects local, private, metadata, or credential-bearing target %s", async (url) => {
    await expect(validateWebhookUrl(url)).resolves.toMatchObject({ ok: false })
  })
})
