import "server-only"

/**
 * Shared guard for /api/cron/* routes. These aren't called by a browser —
 * they're hit by an external scheduler (crontab, Vercel Cron, GitHub
 * Actions, etc.) with `Authorization: Bearer <CRON_SECRET>`. See
 * .env.example for how to wire a scheduler to call them.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const auth = request.headers.get("authorization")
  return auth === `Bearer ${secret}`
}
