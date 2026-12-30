import { describe, expect, it } from "vitest";
import { buildCsp, cspKindFor } from "@/lib/csp";

const jitsi = "https://meet.example.com";

describe("content security policy", () => {
  it("allows scripts only with this request's nonce, never inline", () => {
    const csp = buildCsp({ nonce: "abc123", kind: "default", https: true, development: false, jitsiOrigin: jitsi });
    expect(csp).toContain("script-src 'self' 'nonce-abc123'");
    const scriptDirective = csp.split("; ").find((d) => d.startsWith("script-src")) ?? "";
    expect(scriptDirective).not.toContain("unsafe-inline");
    expect(scriptDirective).not.toContain("unsafe-eval");
  });
  it("adds unsafe-eval only in development", () => {
    const csp = buildCsp({ nonce: "n", kind: "default", https: false, development: true, jitsiOrigin: jitsi });
    expect(csp).toContain("'unsafe-eval'");
  });
  it("lets the video room load its own origin and nothing else new", () => {
    const csp = buildCsp({ nonce: "n", kind: "video", https: true, development: false, jitsiOrigin: jitsi });
    expect(csp).toContain(`script-src 'self' 'nonce-n' ${jitsi}`);
    expect(csp).toContain(`frame-src ${jitsi}`);
    expect(csp).toContain("frame-ancestors 'none'");
  });
  it("lets public forms be framed and load the bot check", () => {
    const csp = buildCsp({ nonce: "n", kind: "form", https: true, development: false, jitsiOrigin: jitsi });
    expect(csp).toContain("frame-ancestors *");
    expect(csp).toContain("https://challenges.cloudflare.com");
  });
  it("picks the policy for each path", () => {
    expect(cspKindFor("/meet/host/abc")).toBe("video");
    expect(cspKindFor("/book/manage/tok/join")).toBe("video");
    expect(cspKindFor("/f/form1")).toBe("form");
    expect(cspKindFor("/dashboard/leads")).toBe("default");
    expect(cspKindFor("/api/v1/leads")).toBe("api");
  });
});
