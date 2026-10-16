import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireOrg } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { MeetingAvailabilityEditor } from "@/components/meetings/meeting-availability-editor"

export const metadata: Metadata = { title: "Meeting availability" }

export default async function MeetingAvailabilityPage() {
  const { organization, membership } = await requireOrg()
  if (!membership.canHostMeetings) redirect("/dashboard")
  const [windows, exceptions] = await Promise.all([
    prisma.meetingAvailability.findMany({ where: { organizationId: organization.id, membershipId: membership.id }, orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }] }),
    prisma.meetingDateException.findMany({ where: { organizationId: organization.id, membershipId: membership.id }, orderBy: { localDate: "asc" } }),
  ])
  return <MeetingAvailabilityEditor
    timezone={membership.meetingTimezone === "UTC" ? organization.timezone : membership.meetingTimezone}
    initialWindows={windows.map(({ dayOfWeek, startMinute, endMinute }) => ({ dayOfWeek, startMinute, endMinute }))}
    initialExceptions={exceptions.map(({ localDate, windows: raw }) => ({ localDate, windows: Array.isArray(raw) ? raw.filter((item): item is { startMinute: number; endMinute: number } => typeof item === "object" && item !== null && "startMinute" in item && "endMinute" in item && typeof item.startMinute === "number" && typeof item.endMinute === "number") : [] }))}
  />
}
