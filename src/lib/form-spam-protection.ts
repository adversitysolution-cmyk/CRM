type SiteverifyResult = {
  success?: boolean;
  hostname?: string;
  action?: string;
};

/** A Turnstile token is valid only after Cloudflare verifies it server-side. */
export async function verifyFormTurnstile(token: unknown, action = "lead_form"): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const appUrl = process.env.APP_URL;
  if (
    !secret ||
    !appUrl ||
    typeof token !== "string" ||
    !token ||
    token.length > 2048
  )
    return false;
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret, response: token }),
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      },
    );
    if (!response.ok) return false;
    const result = (await response.json()) as SiteverifyResult;
    return (
      result.success === true &&
      result.action === action &&
      result.hostname === new URL(appUrl).hostname
    );
  } catch {
    return false;
  }
}
