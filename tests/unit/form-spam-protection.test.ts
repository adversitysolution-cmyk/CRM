import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyFormTurnstile } from "@/lib/form-spam-protection";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Turnstile verification", () => {
  it("rejects missing tokens and mismatched verification responses", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "test-secret");
    vi.stubEnv("APP_URL", "https://forms.example.com");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        action: "other",
        hostname: "forms.example.com",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifyFormTurnstile("")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await verifyFormTurnstile("token")).toBe(false);
  });

  it("accepts only a verified token for the configured host and form action", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "test-secret");
    vi.stubEnv("APP_URL", "https://forms.example.com");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          action: "lead_form",
          hostname: "forms.example.com",
        }),
      }),
    );
    expect(await verifyFormTurnstile("valid-token")).toBe(true);
  });
});
