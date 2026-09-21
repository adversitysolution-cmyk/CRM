import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number }
) => Promise<Buffer>

const N = 16384
const r = 8
const p = 1
const KEY_LENGTH = 64

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, KEY_LENGTH, { N, r, p })
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${derived.toString("base64")}`
}

export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const parts = stored.split("$")
  if (parts.length !== 6 || parts[0] !== "scrypt") return false
  const [, nStr, rStr, pStr, saltB64, hashB64] = parts
  const params = { N: Number(nStr), r: Number(rStr), p: Number(pStr) }
  const salt = Buffer.from(saltB64, "base64")
  const expected = Buffer.from(hashB64, "base64")
  const derived = await scrypt(password, salt, expected.length, params)
  if (derived.length !== expected.length) return false
  return timingSafeEqual(derived, expected)
}

/** Runs a dummy hash comparison so response time does not reveal unknown emails. */
export async function dummyVerify(): Promise<void> {
  await hashPassword("dummy-password-for-timing")
}
