import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarDays, Clock3, ArrowRight, Plus } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatInZone } from "@/lib/timezone";
import { meetingQuestionSchema } from "@/lib/meeting-type-definition";
import { z } from "zod";

export const metadata: Metadata = { title: "Meetings" };

export default async function MeetingsPage() {
  const { organization, membership } = await requireOrg();
  if (!membership.canHostMeetings)
    redirect("/dashboard");
  const [weeklyWindows, exceptions, meetingTypes, upcomingBookings] =
    await Promise.all([
      prisma.meetingAvailability.count({
        where: { organizationId: organization.id, membershipId: membership.id },
      }),
      prisma.meetingDateException.count({
        where: { organizationId: organization.id, membershipId: membership.id },
      }),
      prisma.meetingType.findMany({
        where: { organizationId: organization.id, hostId: membership.userId },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          durationMinutes: true,
          locationType: true,
          isActive: true,
          slug: true,
          _count: { select: { bookings: true } },
        },
      }),
      prisma.meetingBooking.findMany({
        where: {
          organizationId: organization.id,
          hostId: membership.userId,
          status: "CONFIRMED",
          startsAt: { gte: new Date() },
        },
        orderBy: { startsAt: "asc" },
        take: 10,
        select: {
          id: true,
          startsAt: true,
          guestName: true,
          guestEmail: true,
          leadId: true,
          answers: true,
          meetingType: { select: { name: true, questions: true } },
        },
      }),
    ]);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DDE5F7] pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-neutral-500">
            Conversations
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">
            Meetings
          </h1>
          <p className="mt-2 text-sm text-neutral-600">
            Create a meeting type, set your hours, and share its booking link.
          </p>
        </div>
        <Link
          href="/dashboard/conversations/meetings/new"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white"
        >
          <Plus className="size-4" />
          Create meeting type
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Link
          href="/dashboard/conversations/meetings/availability"
          className="group rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs transition-colors hover:border-neutral-400"
        >
          <div className="flex items-center justify-between">
            <Clock3 className="size-5 text-neutral-700" />
            <ArrowRight className="size-4 text-neutral-400 transition-transform group-hover:translate-x-1" />
          </div>
          <h2 className="mt-6 text-lg font-bold text-foreground">
            Availability
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            Set weekly hours, your time zone, and days off.
          </p>
          <p className="mt-4 text-xs font-semibold text-neutral-500">
            {weeklyWindows} weekly time{" "}
            {weeklyWindows === 1 ? "window" : "windows"} · {exceptions} date{" "}
            {exceptions === 1 ? "exception" : "exceptions"}
          </p>
        </Link>
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs">
          <CalendarDays className="size-5 text-neutral-700" />
          <h2 className="mt-6 text-lg font-bold text-foreground">
            Booking links
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            {meetingTypes.length
              ? `${meetingTypes.length} meeting ${meetingTypes.length === 1 ? "type" : "types"} created`
              : "Create your first meeting type to generate a booking link."}
          </p>
        </div>
        <Link
          href="/dashboard/conversations/meetings/calendar"
          className="group rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-2xs transition-colors hover:border-neutral-400"
        >
          <div className="flex items-center justify-between">
            <CalendarDays className="size-5 text-neutral-700" />
            <ArrowRight className="size-4 text-neutral-400 transition-transform group-hover:translate-x-1" />
          </div>
          <h2 className="mt-6 text-lg font-bold text-foreground">Calendar</h2>
          <p className="mt-1 text-sm text-neutral-600">
            See meetings and lead follow-ups by day.
          </p>
        </Link>
      </div>
      <section className="space-y-3">
        <h2 className="text-base font-bold text-foreground">
          Your meeting types
        </h2>
        {meetingTypes.length === 0 && (
          <div className="rounded-2xl border border-dashed border-[#C7D1EE] bg-white p-8 text-center text-sm text-neutral-500">
            No meeting types yet. Start with an introduction or discovery call.
          </div>
        )}
        {meetingTypes.map((type) => (
          <Link
            key={type.id}
            href={`/dashboard/conversations/meetings/${type.id}`}
            className="flex items-center justify-between gap-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 transition-colors hover:border-neutral-400"
          >
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-foreground">{type.name}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${type.isActive ? "bg-emerald-100 text-emerald-800" : "bg-[#ECF1FF] text-neutral-600"}`}
                >
                  {type.isActive ? "Published" : "Draft"}
                </span>
              </div>
              <p className="mt-1 text-xs text-neutral-500">
                {type.durationMinutes} minutes ·{" "}
                {type.locationType.toLowerCase().replaceAll("_", " ")} ·{" "}
                {type._count.bookings} bookings
              </p>
            </div>
            <ArrowRight className="size-4 text-neutral-500" />
          </Link>
        ))}
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-foreground">
            Upcoming bookings
          </h2>
          <Link
            href="/dashboard/conversations/meetings/planned"
            className="text-xs font-semibold text-neutral-700 hover:underline"
          >
            View all meetings →
          </Link>
        </div>
        {upcomingBookings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C7D1EE] bg-white p-6 text-sm text-neutral-500">
            No upcoming bookings yet. Published booking links will appear here
            when someone books.
          </div>
        ) : (
          upcomingBookings.map((booking) => {
            const answers =
              typeof booking.answers === "object" &&
              booking.answers !== null &&
              !Array.isArray(booking.answers)
                ? (booking.answers as Record<string, unknown>)
                : {};
            const savedQuestions = z
              .array(z.object({ id: z.string(), label: z.string() }))
              .safeParse(answers._questions);
            const questions = savedQuestions.success
              ? savedQuestions
              : z
                  .array(meetingQuestionSchema)
                  .safeParse(booking.meetingType.questions);
            return (
              <div
                key={booking.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5"
              >
                <div>
                  <h3 className="font-semibold text-foreground">
                    {booking.guestName} · {booking.meetingType.name}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-600">
                    {formatInZone(booking.startsAt, membership.meetingTimezone)}{" "}
                    · {booking.guestEmail}
                  </p>
                </div>
                {booking.leadId && (
                  <Link
                    href={`/dashboard/calls/${booking.leadId}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-800 hover:underline"
                  >
                    View lead <ArrowRight className="size-3.5" />
                  </Link>
                )}
                {questions.success &&
                  questions.data.some(
                    (question) =>
                      typeof answers[question.id] === "string" &&
                      answers[question.id],
                  ) && (
                    <details className="w-full border-t border-[#E5EBFA] pt-3 text-sm">
                      <summary className="cursor-pointer text-xs font-semibold text-neutral-700">
                        Booking answers
                      </summary>
                      <dl className="mt-3 space-y-2">
                        {questions.data.map((question) =>
                          typeof answers[question.id] === "string" &&
                          answers[question.id] ? (
                            <div key={question.id}>
                              <dt className="text-xs font-semibold text-neutral-600">
                                {question.label}
                              </dt>
                              <dd className="whitespace-pre-wrap break-words text-sm text-foreground">
                                {String(answers[question.id])}
                              </dd>
                            </div>
                          ) : null,
                        )}
                      </dl>
                    </details>
                  )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
