import { createHash, randomBytes } from "node:crypto";

export function newMeetingManagementToken() {
  return randomBytes(32).toString("base64url");
}

export function hashMeetingManagementToken(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return createHash("sha256").update(token).digest("hex");
}
