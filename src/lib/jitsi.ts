import { createHmac, randomBytes } from "node:crypto";

export type JitsiConfig = {
  publicUrl: string;
  appId: string;
  secret: string;
  subject: string;
};

export function getJitsiConfig(): JitsiConfig | null {
  const rawUrl = process.env.JITSI_PUBLIC_URL;
  const appId = process.env.JITSI_JWT_APP_ID;
  const secret = process.env.JITSI_JWT_SECRET;
  if (!rawUrl || !appId || !secret) return null;
  try {
    const url = new URL(rawUrl);
    if (
      url.protocol !== "https:" ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return null;
    return {
      publicUrl: url.origin,
      appId,
      secret,
      // This must match the Jitsi XMPP_DOMAIN, which defaults to meet.jitsi.
      subject: process.env.JITSI_JWT_SUB || "meet.jitsi",
    };
  } catch {
    return null;
  }
}

export function newJitsiRoomName() {
  return `leadhub-${randomBytes(16).toString("hex")}`;
}

export function isJitsiRoomName(
  value: string | null | undefined,
): value is string {
  return Boolean(value && /^leadhub-[a-f0-9]{32}$/.test(value));
}

function base64url(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

export function signJitsiToken(
  config: JitsiConfig,
  input: {
    room: string;
    userId: string;
    name: string;
    email: string;
    moderator: boolean;
    expiresAt: Date;
    now?: Date;
  },
) {
  if (!isJitsiRoomName(input.room)) throw new Error("Invalid Jitsi room");
  const now = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const exp = Math.floor(input.expiresAt.getTime() / 1000);
  if (exp <= now) throw new Error("Meeting join window has ended");
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      aud: config.appId,
      iss: config.appId,
      sub: config.subject,
      room: input.room,
      iat: now,
      nbf: now - 5,
      exp,
      context: {
        user: {
          id: input.userId,
          name: input.name,
          email: input.email,
          moderator: input.moderator,
        },
      },
    }),
  );
  const signature = createHmac("sha256", config.secret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

export function canJoinJitsiBooking(
  booking: { status: string; startsAt: Date; endsAt: Date },
  now = new Date(),
) {
  return (
    booking.status === "CONFIRMED" &&
    now.getTime() >= booking.startsAt.getTime() - 15 * 60_000 &&
    now.getTime() <= booking.endsAt.getTime() + 60 * 60_000
  );
}
