export const WINDOW_HOURS = 24

/** Whether a contact is still inside the 24 hours after they last wrote, when free-form messages are allowed. */
export function windowOpen(lastInboundAt: Date | null | undefined, now = new Date()): boolean {
  return !!lastInboundAt && now.getTime() - lastInboundAt.getTime() < WINDOW_HOURS * 3_600_000
}
