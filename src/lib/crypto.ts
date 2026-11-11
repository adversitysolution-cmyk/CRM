import { randomBytes, createCipheriv, createDecipheriv, createHash, createHmac } from "node:crypto"
import { env } from "@/lib/env"

const ALGORITHM = "aes-256-gcm"
const VERSION = "v1"

function getKey(): Buffer {
  const key = Buffer.from(env.ENCRYPTION_KEY, "base64")
  if (key.length !== 32) {
    throw new Error("ENCRYPTION_KEY must decode to exactly 32 bytes (base64)")
  }
  return key
}

/** Encrypts a string with AES-256-GCM. Format: v1:<iv b64>:<tag b64>:<ciphertext b64> */
export function encrypt(plaintext: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, getKey(), iv)
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return [
    VERSION,
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":")
}

export function decrypt(payload: string): string {
  const parts = payload.split(":")
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Invalid ciphertext format")
  }
  const [, ivB64, tagB64, ciphertextB64] = parts
  const iv = Buffer.from(ivB64, "base64")
  const tag = Buffer.from(tagB64, "base64")
  const ciphertext = Buffer.from(ciphertextB64, "base64")
  const decipher = createDecipheriv(ALGORITHM, getKey(), iv)
  decipher.setAuthTag(tag)
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ])
  return plaintext.toString("utf8")
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url")
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex")
}

/** HMAC-SHA256 signature over a webhook payload, hex-encoded — verified by the receiver against the secret shown to the admin at webhook creation. */
export function hmacSha256Hex(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex")
}
