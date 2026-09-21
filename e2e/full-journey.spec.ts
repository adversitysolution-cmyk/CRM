import { test, expect } from "@playwright/test"

function uniqueEmail() {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
}

test.describe("Onboarding", () => {
  test("landing → signup → company form → empty dashboard checklist", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { name: /every lead/i })).toBeVisible()

    await page.getByRole("link", { name: /get started/i }).first().click()
    await expect(page).toHaveURL(/\/signup/)

    const email = uniqueEmail()
    await page.getByLabel("Name").fill("Test Owner")
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /create account/i }).click()

    await expect(page).toHaveURL(/\/onboarding/)
    await page.getByLabel("Company name").fill("Acme Test Co")
    await page.getByRole("button", { name: /create workspace/i }).click()

    await expect(page).toHaveURL(/\/dashboard/)
    await expect(page.getByText(/company created/i)).toBeVisible()
    await expect(page.getByText(/connect your first lead source/i)).toBeVisible()
  })
})

test.describe("Full lead flow", () => {
  test("connect a website source, post a lead, see it, download Excel", async ({ page, request }) => {
    const email = uniqueEmail()
    await page.goto("/signup")
    await page.getByLabel("Name").fill("Lead Flow Owner")
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /create account/i }).click()
    await page.getByLabel("Company name").fill("Lead Flow Co")
    await page.getByRole("button", { name: /create workspace/i }).click()

    await page.goto("/dashboard/sources/new")
    await page.getByText("Website or any app").click()
    await page.getByLabel("Source name").fill("Website form")
    await page.getByRole("button", { name: /connect source/i }).click()

    await expect(page).toHaveURL(/\/dashboard\/sources\//)
    const webhookInput = page.locator('input[readonly]').first()
    const webhookUrl = await webhookInput.inputValue()

    const response = await request.post(webhookUrl, {
      data: { name: "Jane Doe", email: "jane@example.com", phone: "+15551234567" },
    })
    expect(response.ok()).toBeTruthy()

    await page.goto("/dashboard/leads")
    await expect(page.getByText("jane@example.com")).toBeVisible()

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /download/i }).click(),
      page.getByText("Excel (.xlsx)").click(),
    ])
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/)
  })
})

test.describe("API key flow", () => {
  test("create a key, read leads, revoke, get 401", async ({ page, request }) => {
    const email = uniqueEmail()
    await page.goto("/signup")
    await page.getByLabel("Name").fill("API Owner")
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /create account/i }).click()
    await page.getByLabel("Company name").fill("API Co")
    await page.getByRole("button", { name: /create workspace/i }).click()

    await page.goto("/dashboard/api-keys")
    await page.getByRole("button", { name: /create api key/i }).click()
    await page.getByLabel("Name").fill("Test integration")
    await page.getByRole("button", { name: /^create key$/i }).click()

    const keyText = await page.locator("[class*=font-mono]").first().innerText()
    const key = keyText.trim()

    const listResponse = await request.get("/api/v1/leads", {
      headers: { Authorization: `Bearer ${key}` },
    })
    expect(listResponse.status()).toBe(200)

    await page.getByRole("button", { name: /close/i }).click().catch(() => {})
    await page.goto("/dashboard/api-keys")
    await page.getByRole("button", { name: /revoke/i }).first().click()
    await page.getByRole("button", { name: /^revoke$/i }).click()

    const revokedResponse = await request.get("/api/v1/leads", {
      headers: { Authorization: `Bearer ${key}` },
    })
    expect(revokedResponse.status()).toBe(401)
  })
})

test.describe("Isolation", () => {
  test("a second company sees no leads and 404s on the first company's source URL", async ({ page, request }) => {
    const emailA = uniqueEmail()
    await page.goto("/signup")
    await page.getByLabel("Name").fill("Owner A")
    await page.getByLabel("Email").fill(emailA)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /create account/i }).click()
    await page.getByLabel("Company name").fill("Company A")
    await page.getByRole("button", { name: /create workspace/i }).click()

    await page.goto("/dashboard/sources/new")
    await page.getByText("Website or any app").click()
    await page.getByLabel("Source name").fill("A's website")
    await page.getByRole("button", { name: /connect source/i }).click()
    const webhookUrl = await page.locator('input[readonly]').first().inputValue()

    await page.context().clearCookies()

    const emailB = uniqueEmail()
    await page.goto("/signup")
    await page.getByLabel("Name").fill("Owner B")
    await page.getByLabel("Email").fill(emailB)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /create account/i }).click()
    await page.getByLabel("Company name").fill("Company B")
    await page.getByRole("button", { name: /create workspace/i }).click()

    await page.goto("/dashboard/leads")
    await expect(page.getByText(/no leads yet/i)).toBeVisible()

    const response = await request.get(webhookUrl)
    expect(response.status()).toBe(404)
  })
})

test.describe("Auth", () => {
  test("logout redirects protected pages to login, login restores access", async ({ page }) => {
    const email = uniqueEmail()
    await page.goto("/signup")
    await page.getByLabel("Name").fill("Auth Owner")
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /create account/i }).click()
    await page.getByLabel("Company name").fill("Auth Co")
    await page.getByRole("button", { name: /create workspace/i }).click()

    await page.goto("/dashboard/settings")
    await expect(page).toHaveURL(/\/dashboard\/settings/)

    await page.evaluate(() => {
      document.cookie = "lh_session=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;"
    })
    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/login/)

    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /log in/i }).click()
    await expect(page).toHaveURL(/\/dashboard/)
  })
})

test.describe("Mobile smoke", () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test("sidebar opens as a sheet and the leads table scrolls", async ({ page }) => {
    const email = uniqueEmail()
    await page.goto("/signup")
    await page.getByLabel("Name").fill("Mobile Owner")
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password").fill("a-very-secure-password")
    await page.getByRole("button", { name: /create account/i }).click()
    await page.getByLabel("Company name").fill("Mobile Co")
    await page.getByRole("button", { name: /create workspace/i }).click()

    await page.goto("/dashboard/leads")
    const trigger = page.locator("button[data-sidebar='trigger']").first()
    await trigger.click()
    await expect(page.locator("[data-slot='sheet-content']")).toBeVisible()

    const html = await page.evaluate(() => document.documentElement.scrollWidth)
    const viewportWidth = 375
    expect(html).toBeLessThanOrEqual(viewportWidth + 5)
  })
})
