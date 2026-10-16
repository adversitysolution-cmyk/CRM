import Link from "next/link";
import type { Metadata } from "next";
import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { formatInZone } from "@/lib/timezone";
import { meetingQuestionSchema } from "@/lib/meeting-type-definition";
import { CancelHostedBookingButton } from "@/components/meetings/cancel-hosted-booking-button";

export const metadata: Metadata = { title: "Planned meetings" };
const pageSize = 25;

export default async function PlannedMeetingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const { organization, membership } = await requireOrg();
  if (!membership.canHostMeetings)
    redirect("/dashboard");
  const params = await searchParams;
  const tab =
    params.tab === "past" || params.tab === "canceled"
      ? params.tab
      : "upcoming";
  const requestedPage = Number(params.page);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, 1000)
      : 1;
  const now = new Date();
  const joinWindowEnd = new Date(now.getTime() - 60 * 60_000);
  const where: Prisma.MeetingBookingWhereInput = {
    organizationId: organization.id,
    hostId: membership.userId,
    ...(tab === "canceled"
      ? { status: "CANCELLED" }
      : tab === "past"
        ? {
            OR: [
              { status: "COMPLETED" },
              { status: "CONFIRMED", endsAt: { lt: joinWindowEnd } },
            ],
          }
        : { status: "CONFIRMED", endsAt: { gte: joinWindowEnd } }),
  };
  const [count, bookings] = await Promise.all([
    prisma.meetingBooking.count({ where }),
    prisma.meetingBooking.findMany({
      where,
      orderBy: { startsAt: tab === "upcoming" ? "asc" : "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        guestName: true,
        guestEmail: true,
        guestPhone: true,
        locationType: true,
        locationDetails: true,
        answers: true,
        status: true,
        leadId: true,
        meetingType: {
          select: {
            name: true,
            locationType: true,
            locationDetails: true,
            questions: true,
          },
        },
      },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="border-b border-[#DDE5F7] pb-5">
        <Link
          href="/dashboard/conversations/meetings"
          className="text-xs font-semibold text-neutral-500"
        >
          ← Meetings
        </Link>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">
          Planned meetings
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Review bookings, guest answers, and cancellations.
        </p>
      </div>
      <nav
        aria-label="Meeting status"
        className="flex gap-2 rounded-xl bg-[#F0EEE8] p-1"
      >
        {(["upcoming", "past", "canceled"] as const).map((item) => (
          <Link
            key={item}
            href={`?tab=${item}`}
            aria-current={tab === item ? "page" : undefined}
            className={`rounded-lg px-4 py-2 text-sm font-semibold capitalize ${tab === item ? "bg-white text-foreground shadow-sm" : "text-neutral-600"}`}
          >
            {item}
          </Link>
        ))}
      </nav>
      {bookings.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#C7D1EE] bg-white p-8 text-center text-sm text-neutral-500">
          No {tab} meetings.
        </div>
      )}
      <div className="space-y-3">
        {bookings.map((booking) => {
          const rawAnswers =
            typeof booking.answers === "object" &&
            booking.answers &&
            !Array.isArray(booking.answers)
              ? (booking.answers as Record<string, unknown>)
              : {};
          const snapshot = z
            .array(z.object({ id: z.string(), label: z.string() }))
            .safeParse(rawAnswers._questions);
          const questions = snapshot.success
            ? snapshot.data
            : (z
                .array(meetingQuestionSchema)
                .safeParse(booking.meetingType.questions).data ?? []);
          return (
            <article
              key={booking.id}
              className="rounded-2xl border border-[#DCE3F5] bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-bold">
                    {booking.guestName} · {booking.meetingType.name}
                  </h2>
                  <p className="mt-1 text-sm text-neutral-600">
                    {formatInZone(booking.startsAt, membership.meetingTimezone)}{" "}
                    · {booking.guestEmail}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {(booking.locationType ?? booking.meetingType.locationType)
                      .toLowerCase()
                      .replaceAll("_", " ")}
                    {(booking.locationType ??
                      booking.meetingType.locationType) === "IN_PERSON"
                      ? ` · ${booking.locationDetails ?? booking.meetingType.locationDetails}`
                      : ""}
                  </p>
                </div>
                <span className="rounded-full bg-[#ECF1FF] px-2 py-1 text-[11px] font-semibold capitalize">
                  {booking.status.toLowerCase()}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[#E5EBFA] pt-3">
                {booking.leadId && (
                  <Link
                    href={`/dashboard/calls/${booking.leadId}`}
                    className="text-xs font-semibold underline"
                  >
                    View lead
                  </Link>
                )}
                {(booking.locationType ?? booking.meetingType.locationType) ===
                  "EXTERNAL_LINK" &&
                  /^https:\/\//.test(
                    booking.locationDetails ??
                      booking.meetingType.locationDetails ??
                      "",
                  ) && (
                    <a
                      href={
                        booking.locationDetails ??
                        booking.meetingType.locationDetails ??
                        ""
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold underline"
                    >
                      Open meeting link
                    </a>
                  )}
                {(booking.locationType ?? booking.meetingType.locationType) ===
                  "VIDEO" &&
                  tab === "upcoming" && (
                    <Link
                      href={`/meet/host/${booking.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold underline"
                    >
                      Join video as host
                    </Link>
                  )}
                {tab === "upcoming" && (
                  <CancelHostedBookingButton bookingId={booking.id} />
                )}
              </div>
              {questions.some(
                (question) =>
                  typeof rawAnswers[question.id] === "string" &&
                  rawAnswers[question.id],
              ) && (
                <details className="mt-4 border-t border-[#E5EBFA] pt-3">
                  <summary className="cursor-pointer text-xs font-semibold">
                    Guest answers
                  </summary>
                  <dl className="mt-3 space-y-2">
                    {questions.map((question) =>
                      typeof rawAnswers[question.id] === "string" &&
                      rawAnswers[question.id] ? (
                        <div key={question.id}>
                          <dt className="text-xs font-semibold text-neutral-600">
                            {question.label}
                          </dt>
                          <dd className="whitespace-pre-wrap break-words text-sm">
                            {String(rawAnswers[question.id])}
                          </dd>
                        </div>
                      ) : null,
                    )}
                  </dl>
                </details>
              )}
            </article>
          );
        })}
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span>
            Page {Math.min(page, totalPages)} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`?tab=${tab}&page=${page - 1}`}
                className="rounded-lg border px-3 py-2"
              >
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={`?tab=${tab}&page=${page + 1}`}
                className="rounded-lg border px-3 py-2"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
