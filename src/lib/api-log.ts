import "server-only"
import { prisma } from "@/lib/db"

/**
 * Fire-and-forget request logger for admin analytics. Never awaited by
 * callers and never throws into the request path — a logging failure must
 * not affect the API response.
 */
export function logApiRequest(entry: {
  organizationId: string
  apiKeyId: string | null
  method: string
  path: string
  statusCode: number
  latencyMs: number
}) {
  prisma.apiRequestLog.create({ data: entry }).catch((err) => {
    console.error(
      JSON.stringify({ event: "api_log_write_failed", error: err instanceof Error ? err.message : "unknown" })
    )
  })
}
