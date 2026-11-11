import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  canJoinJitsiBooking,
  isJitsiRoomName,
  newJitsiRoomName,
  signJitsiToken,
} from "@/lib/jitsi";

const config = {
  publicUrl: "https://meet.dotspeaks.com",
  appId: "dotspeaks",
  subject: "meet.jitsi",
  secret: "local-test-only-secret",
};

describe("Jitsi booking tokens", () => {
  it("signs a short-lived token limited to one random LeadHub room", () => {
    const room = newJitsiRoomName();
    expect(isJitsiRoomName(room)).toBe(true);
    const token = signJitsiToken(config, {
      room,
      userId: "guest-123",
      name: "Guest",
      email: "guest@example.com",
      moderator: false,
      now: new Date("2026-10-08T08:00:00Z"),
      expiresAt: new Date("2026-10-08T09:00:00Z"),
    });
    const [header, payload, signature] = token.split(".");
    expect(signature).toBe(
      createHmac("sha256", config.secret)
        .update(`${header}.${payload}`)
        .digest("base64url"),
    );
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    expect(claims).toMatchObject({
      aud: "dotspeaks",
      iss: "dotspeaks",
      sub: "meet.jitsi",
      room,
      exp: Date.parse("2026-10-08T09:00:00Z") / 1000,
      context: { user: { id: "guest-123", moderator: false } },
    });
    expect(claims.room).not.toBe("*");
  });

  it("only opens the room around a confirmed booking", () => {
    const booking = {
      status: "CONFIRMED",
      startsAt: new Date("2026-10-08T09:00:00Z"),
      endsAt: new Date("2026-10-08T09:30:00Z"),
    };
    expect(canJoinJitsiBooking(booking, new Date("2026-10-08T08:44:00Z"))).toBe(
      false,
    );
    expect(canJoinJitsiBooking(booking, new Date("2026-10-08T08:45:00Z"))).toBe(
      true,
    );
    expect(canJoinJitsiBooking(booking, new Date("2026-10-08T10:31:00Z"))).toBe(
      false,
    );
    expect(
      canJoinJitsiBooking(
        { ...booking, status: "CANCELLED" },
        new Date("2026-10-08T09:00:00Z"),
      ),
    ).toBe(false);
  });
});
