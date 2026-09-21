import { randomBytes } from "node:crypto"
import { sha256Hex } from "@/lib/crypto"

const PREFIX = "lh_"

export type GeneratedApiKey = {
  fullKey: string
  prefix: string
  keyHash: string
}

export function generateApiKey(): GeneratedApiKey {
  const raw = randomBytes(32).toString("base64url")
  const fullKey = `${PREFIX}${raw}`
  return {
    fullKey,
    prefix: fullKey.slice(0, 10),
    keyHash: sha256Hex(fullKey),
  }
}
