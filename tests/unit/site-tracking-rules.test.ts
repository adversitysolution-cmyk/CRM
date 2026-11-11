import { describe, expect, it } from "vitest"
import { cleanPage, describeVisit, hostAllowed, isTrackingKey, isVisitorKey, matchProduct, newTrackingKey, normalizeHost, parseDomains, sourceOf } from "@/lib/site-tracking-rules"

describe("hosts", () => {
  it("normalises what people type", () => {
    expect(normalizeHost("https://www.TechNest.in:8080/shop?x=1")).toBe("technest.in")
    expect(normalizeHost("technest.in")).toBe("technest.in")
    expect(normalizeHost("not a site")).toBeNull()
    expect(normalizeHost("")).toBeNull()
    expect(normalizeHost("javascript:alert(1)")).toBeNull()
  })
  it("parses a list and rejects a bad entry", () => {
    expect(parseDomains("technest.in, WWW.technest.in\nshop.example.com")).toEqual({ ok: true, domains: ["technest.in", "shop.example.com"] })
    expect(parseDomains("technest.in nope!")).toEqual({ ok: false, bad: "nope!" })
    expect(parseDomains("")).toEqual({ ok: true, domains: [] })
  })
  it("allows a site and its sub-sites only", () => {
    const domains = ["technest.in"]
    expect(hostAllowed(domains, "technest.in")).toBe(true)
    expect(hostAllowed(domains, "shop.technest.in")).toBe(true)
    expect(hostAllowed(domains, "evil-technest.in")).toBe(false)
    expect(hostAllowed(domains, "technest.in.evil.com")).toBe(false)
    expect(hostAllowed([], "technest.in")).toBe(false)
    expect(hostAllowed(domains, null)).toBe(false)
  })
})

describe("what is kept of an address", () => {
  it("drops the query and fragment", () => {
    expect(cleanPage("https://www.technest.in/laptops/macbook-air/?email=a@b.com&q=secret#top")).toEqual({ host: "technest.in", path: "/laptops/macbook-air" })
    expect(cleanPage("https://technest.in")).toEqual({ host: "technest.in", path: "/" })
  })
  it("refuses other schemes and junk", () => {
    expect(cleanPage("javascript:alert(1)")).toBeNull()
    expect(cleanPage("ftp://technest.in/x")).toBeNull()
    expect(cleanPage(42)).toBeNull()
    expect(cleanPage("x".repeat(3000))).toBeNull()
  })
})

describe("keys", () => {
  it("makes keys that pass their own check", () => {
    expect(isTrackingKey(newTrackingKey())).toBe(true)
    expect(isTrackingKey("lh_short")).toBe(false)
    expect(isVisitorKey("a".repeat(36))).toBe(true)
    expect(isVisitorKey("short")).toBe(false)
    expect(isVisitorKey("bad key with spaces!!")).toBe(false)
  })
})

describe("source and product", () => {
  it("prefers the campaign tag, then the referrer, else direct", () => {
    expect(sourceOf({ utmSource: "Instagram", referrer: "https://google.com/", ownHost: "technest.in" })).toBe("instagram")
    expect(sourceOf({ referrer: "https://www.google.com/search?q=x", ownHost: "technest.in" })).toBe("google.com")
    expect(sourceOf({ referrer: "https://shop.technest.in/a", ownHost: "technest.in" })).toBe("direct")
    expect(sourceOf({ ownHost: "technest.in" })).toBe("direct")
  })
  it("finds a product by its website address", () => {
    const products = [{ id: "a", productUrl: "https://technest.in/laptops/macbook-air/" }, { id: "b", productUrl: null }]
    expect(matchProduct(products, { host: "technest.in", path: "/laptops/macbook-air" })).toBe("a")
    expect(matchProduct(products, { host: "technest.in", path: "/Laptops/MacBook-Air" })).toBe("a")
    expect(matchProduct(products, { host: "other.in", path: "/laptops/macbook-air" })).toBeNull()
  })
  it("describes a visit briefly", () => {
    expect(describeVisit([])).toBe("Visited your website")
    expect(describeVisit(["MacBook Air"])).toBe("Visited your website: MacBook Air")
    expect(describeVisit(["A", "B", "C", "D"])).toBe("Visited your website: A, B and 2 more pages")
  })
})
