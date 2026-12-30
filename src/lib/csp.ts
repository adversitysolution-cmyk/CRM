/**
 * The Content-Security-Policy for each kind of page. Scripts may run only when they carry this request's nonce, so an injected
 * script without it is refused by the browser. Styles still allow inline styles, which the React components use.
 */

export type CspKind = "default" | "video" | "form" | "api"

/** A fresh nonce for one response. Written with btoa so it also runs in the Edge runtime that serves middleware. */
export function createNonce(): string {
  return btoa(crypto.randomUUID());
}

/** The origin of the video service, from the public URL setting. Anything that is not HTTPS falls back to the default service. */
export function jitsiOriginFromEnv(value: string | undefined): string {
  const fallback = "https://meet.dotspeaks.com";
  try {
    const url = new URL(value || fallback);
    return url.protocol === "https:" ? url.origin : fallback;
  } catch {
    return fallback;
  }
}

/** The kind of policy a path needs: video rooms and public forms each get a looser policy for what they embed. */
export function cspKindFor(pathname: string): CspKind {
  if (pathname.startsWith("/meet/host/") || /^\/book\/manage\/[^/]+\/join(\/|$)/.test(pathname)) return "video";
  if (pathname.startsWith("/f/")) return "form";
  if (pathname.startsWith("/api/")) return "api";
  return "default";
}

export function buildCsp(input: { nonce: string; kind: CspKind; https: boolean; development: boolean; jitsiOrigin: string }): string {
  if (input.kind === "api") return "default-src 'none'; frame-ancestors 'none'";
  const scriptSources = ["'self'", `'nonce-${input.nonce}'`];
  if (input.development) scriptSources.push("'unsafe-eval'");
  if (input.kind === "video") scriptSources.push(input.jitsiOrigin);
  if (input.kind === "form") scriptSources.push("https://challenges.cloudflare.com");
  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    input.kind === "form" ? "frame-ancestors *" : "frame-ancestors 'none'",
  ];
  if (input.kind === "video") directives.push(`frame-src ${input.jitsiOrigin}`);
  if (input.kind === "form") directives.push("frame-src https://challenges.cloudflare.com");
  if (input.https) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
