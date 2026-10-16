/**
 * Opens a few database connections as soon as the server starts and keeps them
 * alive. Without this the first page after a start (or after a quiet spell)
 * pays for several brand-new connections, which is very slow when the database
 * is reached over a tunnel or a distant network.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { prisma } = await import("@/lib/db")

  const WARM_CONNECTIONS = 6
  const ping = () =>
    Promise.allSettled(Array.from({ length: WARM_CONNECTIONS }, () => prisma.$queryRaw`SELECT 1`))

  void ping()
  setInterval(() => void ping(), 20_000).unref()
}
