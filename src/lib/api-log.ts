import "server-only"
import { prisma } from "@/lib/db"

/**
 * Fire-and-forget request logger for admin analytics. Never awaited by
 * callers and never throws into the request path — a logging failure must
 * not affect the API response.
 */
const pendingWrites = new Set<Promise<unknown>>()

/**
 * Waits for every log write still in flight. Tests call this before they clear tables, so a late log row cannot lock a table
 * that is being truncated. Production never needs it.
 */
export async function flushApiLogs(): Promise<void> {
  while (pendingWrites.size > 0) await Promise.allSettled([...pendingWrites])
}

export function logApiRequest(entry: {
  organizationId: string
  apiKeyId: string | null
  method: string
  path: string
  statusCode: number
  latencyMs: number
}) {
  const write = prisma.apiRequestLog
    .create({ data: entry })
    .catch((err) => {
      console.error(
        JSON.stringify({ event: "api_log_write_failed", error: err instanceof Error ? err.message : "unknown" })
      )
    })
    .finally(() => pendingWrites.delete(write))
  pendingWrites.add(write)
}
