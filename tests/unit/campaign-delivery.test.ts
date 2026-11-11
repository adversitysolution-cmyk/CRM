import { describe, expect, it } from "vitest"
import type { CampaignEmail, CampaignRecipient } from "@prisma/client"
import { campaignToken, composeCampaignEmail, validCampaignToken } from "@/lib/campaign-delivery"

describe("campaign delivery rendering", () => {
  it("signs recipient links and rejects tampered destinations", () => {
    const token = campaignToken("click", "recipient-1", "https://example.com/offer")
    expect(validCampaignToken("click", "recipient-1", token, "https://example.com/offer")).toBe(true)
    expect(validCampaignToken("click", "recipient-1", token, "https://other.example/offer")).toBe(false)
  })

  it("adds measured links, UTM values, and mandatory unsubscribe", () => {
    const email = { html: '<p>Welcome</p><a href="https://shop.example/offer?a=1">Shop</a>', text: "Welcome", senderName: "Example", settings: {
      personalizeTo: true, replyToEmail: "", utmTracking: true, utmCampaign: "october-sale", expiresAt: "",
      customUnsubscribeUrl: "", headerText: "Hello", footerText: "Example Ltd", viewInBrowser: true,
    } } as Pick<CampaignEmail, "html" | "text" | "senderName" | "settings">
    const recipient = { id: "recipient-1", email: "a@example.com", name: "A Customer" } as CampaignRecipient
    const message = composeCampaignEmail(email, recipient, "Campaign")
    expect(message.to).toEqual({ name: "A Customer", address: "a@example.com" })
    expect(message.html).toContain("utm_campaign%3Doctober-sale")
    expect(message.html).toContain("/api/campaigns/click/recipient-1")
    expect(message.html).toContain("/api/campaigns/unsubscribe/recipient-1")
    expect(message.html).toContain("View in browser")
    expect(message.text).toContain("Unsubscribe:")
  })
})
