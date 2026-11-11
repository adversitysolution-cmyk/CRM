import "server-only"
import { prisma } from "@/lib/db"
import { decrypt } from "@/lib/crypto"

/**
 * Meta signs a webhook with the secret of the app it was sent for. LeadHub's own app has one secret in the environment; a number connected
 * through a client's own app has that app's secret stored with the number. This lists the secrets worth trying for one request, found from
 * the numbers and accounts the request names (read from the body, which is not trusted yet: it only chooses which stored secrets to try), so an unknown sender gets only LeadHub's own secret.
 */
export async function secretsFor(payload: unknown, ownSecret: string): Promise<string[]> {
  const phoneNumberIds = new Set<string>()
  const wabaIds = new Set<string>()
  const entries = Array.isArray((payload as { entry?: unknown })?.entry) ? ((payload as { entry: unknown[] }).entry) : []
  for (const entry of entries.slice(0, 50)) {
    const row = entry as { id?: unknown; changes?: unknown }
    if (typeof row.id === "string" || typeof row.id === "number") wabaIds.add(String(row.id))
    for (const change of Array.isArray(row.changes) ? row.changes.slice(0, 50) : []) {
      const value = (change as { value?: { metadata?: { phone_number_id?: unknown }; phone_number_id?: unknown } })?.value
      for (const id of [value?.metadata?.phone_number_id, value?.phone_number_id]) if (typeof id === "string" || typeof id === "number") phoneNumberIds.add(String(id))
    }
  }
  const secrets = new Set<string>()
  if (phoneNumberIds.size || wabaIds.size) {
    const rows = await prisma.whatsAppAccount.findMany({
      where: { appSecretEncrypted: { not: null }, OR: [{ phoneNumberId: { in: [...phoneNumberIds] } }, { wabaId: { in: [...wabaIds] } }] },
      select: { appSecretEncrypted: true },
      take: 20,
    })
    for (const row of rows) {
      try { secrets.add(decrypt(row.appSecretEncrypted as string)) } catch { /* a secret that cannot be read is simply not tried */ }
    }
  }
  if (ownSecret) secrets.add(ownSecret)
  return [...secrets]
}
