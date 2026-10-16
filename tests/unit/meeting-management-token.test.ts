import { describe, expect, it } from "vitest";
import {
  hashMeetingManagementToken,
  newMeetingManagementToken,
} from "@/lib/meeting-management-token";

describe("meeting management tokens", () => {
  it("generates opaque, unique tokens and stores only a stable hash", () => {
    const first = newMeetingManagementToken();
    const second = newMeetingManagementToken();
    expect(first).toHaveLength(43);
    expect(first).not.toBe(second);
    expect(hashMeetingManagementToken(first)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashMeetingManagementToken(first)).not.toBe(first);
    expect(hashMeetingManagementToken(first)).not.toBe(
      hashMeetingManagementToken(second),
    );
  });

  it("rejects malformed tokens before a database lookup", () => {
    expect(hashMeetingManagementToken("short")).toBeNull();
    expect(hashMeetingManagementToken("a".repeat(42) + ".")).toBeNull();
  });
});
