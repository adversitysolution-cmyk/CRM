import "server-only"
import { cookies } from "next/headers"
import { formatDateInZone } from "@/lib/timezone"

export const WAITING_NOTICE_COOKIE = "lh_waiting_hidden"

/** True when this person hid the "leads are waiting" notice earlier today (workspace time). */
export async function waitingNoticeHiddenToday(userId: string, timeZone: string) {
  const value = (await cookies()).get(WAITING_NOTICE_COOKIE)?.value
  return value === `${userId}:${formatDateInZone(new Date(), timeZone)}`
}
