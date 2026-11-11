import { PrismaClient } from "@prisma/client"

/**
 * Connection-level failures that happen before a statement runs (database
 * unreachable, connection closed, pool timed out). They are safe to retry, and
 * retrying hides the short drops a tunnel or a restarting database causes.
 */
const TRANSIENT_CODES = new Set(["P1001", "P1002", "P1017", "P2024"])
const RETRY_DELAYS_MS = [400, 1200, 2500]

function isTransient(error: unknown) {
  const code = (error as { code?: unknown })?.code
  return typeof code === "string" && TRANSIENT_CODES.has(code)
}

const JOINABLE_READS = new Set(["findMany", "findFirst", "findFirstOrThrow", "findUnique", "findUniqueOrThrow"])

/** True when a read asks for related records, which Prisma would otherwise fetch with one extra query each. */
function loadsRelations(args: unknown) {
  const { include, select } = (args ?? {}) as { include?: object; select?: Record<string, unknown> }
  if (include) return true
  return !!select && Object.entries(select).some(([key, value]) => key !== "_count" && typeof value === "object" && value !== null)
}

function createClient() {
  const client = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  })
  // Cast back to PrismaClient: the extension only wraps query execution, so the public API is unchanged
  // and transaction helpers keep their familiar types.
  return client.$extends({
    query: {
      async $allOperations({ operation, args, query }) {
        // Fetch related records in the same database round trip: every extra query costs a full network delay.
        const joined = JOINABLE_READS.has(operation) && loadsRelations(args) && !(args as { relationLoadStrategy?: string }).relationLoadStrategy
        const withJoin = joined ? { ...(args as object), relationLoadStrategy: "join" } : args
        for (let attempt = 0; ; attempt++) {
          try {
            try {
              return await query(withJoin)
            } catch (error) {
              if (!joined || (error as { name?: string })?.name !== "PrismaClientValidationError") throw error
              return await query(args) // this particular query shape cannot be joined
            }
          } catch (error) {
            const delay = RETRY_DELAYS_MS[attempt]
            if (delay === undefined || !isTransient(error)) throw error
            await new Promise((resolve) => setTimeout(resolve, delay))
          }
        }
      },
    },
  }) as unknown as PrismaClient
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma
}
