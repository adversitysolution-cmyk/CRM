"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Phone,
  Video,
} from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { addDays } from "@/lib/timezone";
import type { z } from "zod";
import type { meetingQuestionSchema } from "@/lib/meeting-type-definition";
import { TurnstileWidget } from "@/components/forms/turnstile-widget";

type Question = z.infer<typeof meetingQuestionSchema>;
type Slot = { startsAt: string; endsAt: string };
type Location = "VIDEO" | "PHONE" | "IN_PERSON" | "EXTERNAL_LINK";
const inputClass =
  "h-11 w-full rounded-xl border border-[#C7D1EE] bg-white px-3.5 text-sm text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/10";

function dateObject(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}
function dateString(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
function timeLabel(value: string, timezone: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

export function PublicMeetingBooking({
  organizationId,
  slug,
  leadToken,
  prefill,
  organizationName,
  hostName,
  title,
  description,
  durationMinutes,
  locationType,
  locationDetails,
  timezone,
  hostToday,
  unavailableDates = [],
  horizonDays,
  questions,
  turnstileSiteKey,
}: {
  organizationId: string;
  slug: string;
  leadToken?: string;
  prefill?: { name: string; email: string; phone: string };
  organizationName: string;
  hostName: string;
  title: string;
  description: string;
  durationMinutes: number;
  locationType: Location;
  locationDetails: string;
  timezone: string;
  hostToday: string;
  unavailableDates?: string[];
  horizonDays: number;
  questions: Question[];
  turnstileSiteKey?: string;
}) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const [slots, setSlots] = React.useState<Slot[]>([]);
  const [slot, setSlot] = React.useState<Slot | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState<{
    startsAt: string;
    emailSent: boolean;
    managementPath: string;
  } | null>(null);
  // Days with nothing bookable are greyed out; a day found empty after opening it joins them.
  const [emptyDays, setEmptyDays] = React.useState<string[]>([]);
  const closedDates = React.useMemo(() => [...unavailableDates, ...emptyDays], [unavailableDates, emptyDays]);
  const [visitorTimezone, setVisitorTimezone] = React.useState(timezone);
  const [name, setName] = React.useState(prefill?.name ?? "");
  const [email, setEmail] = React.useState(prefill?.email ?? "");
  const [phone, setPhone] = React.useState(prefill?.phone ?? "");
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [privacyAccepted, setPrivacyAccepted] = React.useState(false);
  const [website, setWebsite] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState("");
  const [turnstileReset, setTurnstileReset] = React.useState(0);
  React.useEffect(() => {
    setVisitorTimezone(
      Intl.DateTimeFormat().resolvedOptions().timeZone || timezone,
    );
  }, [timezone]);

  React.useEffect(() => {
    if (!selectedDate) return;
    const controller = new AbortController();
    setLoading(true);
    setSlots([]);
    setSlot(null);
    setError("");
    fetch(
      `/api/bookings/${organizationId}/${slug}/slots?date=${selectedDate}`,
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (response) => {
        const data = (await response.json()) as {
          slots?: Slot[];
          message?: string;
        };
        if (!response.ok)
          throw new Error(data.message ?? "Could not load times");
        setSlots(data.slots ?? []);
        if (!(data.slots ?? []).length) setEmptyDays((days) => (days.includes(selectedDate) ? days : [...days, selectedDate]));
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof Error ? reason.message : "Could not load times",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [organizationId, slug, selectedDate]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!slot || !selectedDate || submitting) return;
    if (turnstileSiteKey && !turnstileToken) {
      setError("Complete the spam check before booking.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(`/api/bookings/${organizationId}/${slug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          startsAt: slot.startsAt,
          name,
          email,
          phone,
          answers,
          privacyAccepted,
          website,
          leadToken,
          turnstileToken,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        message?: string;
        startsAt?: string;
        emailSent?: boolean;
        managementPath?: string;
      };
      if (!response.ok || !result.ok || !result.startsAt) {
        setError(result.message ?? "Could not complete the booking");
        if (response.status === 409) {
          setSlot(null);
          setSelectedDate(null);
        }
        return;
      }
      setSuccess({
        startsAt: result.startsAt,
        emailSent: result.emailSent === true,
        managementPath: result.managementPath ?? "",
      });
      if (result.managementPath) {
        router.replace(`${result.managementPath}?booked=1`);
      }
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setSubmitting(false);
      if (turnstileSiteKey) {
        setTurnstileToken("");
        setTurnstileReset((value) => value + 1);
      }
    }
  }

  const locationLabel =
    locationType === "PHONE"
      ? "Phone call"
      : locationType === "IN_PERSON"
        ? `In person · ${locationDetails}`
        : locationType === "EXTERNAL_LINK"
          ? "Online meeting"
          : "Video call";
  const Icon =
    locationType === "PHONE"
      ? Phone
      : locationType === "IN_PERSON"
        ? MapPin
        : Video;
  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-8 text-foreground sm:px-6 sm:py-16">
      <div className="mx-auto max-w-5xl">
        <div className="mb-7 flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-xl bg-brand text-sm font-bold text-white">
            {organizationName.slice(0, 1).toUpperCase()}
          </span>
          <span className="text-sm font-bold">{organizationName}</span>
        </div>
        {success ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#DCE3F5] bg-white p-8 text-center shadow-sm">
            <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
            <h1 className="mt-5 text-2xl font-extrabold">
              Your meeting is booked
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              {title} with {hostName}
            </p>
            <p className="mt-5 rounded-xl bg-[#F5F8FF] p-4 text-sm font-semibold">
              {new Intl.DateTimeFormat("en-US", {
                timeZone: visitorTimezone,
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
                timeZoneName: "short",
              }).format(new Date(success.startsAt))}
            </p>
            <p className="mt-5 text-xs text-neutral-600">
              {success.emailSent
                ? `Confirmation sent to ${email}.`
                : "Your booking is saved. Email delivery is currently unavailable; please save these details."}
            </p>
            {success.managementPath && (
              <div className="mt-4 flex flex-col items-center gap-2">
                {locationType === "VIDEO" && (
                  <Link
                    href={`${success.managementPath}/join`}
                    className="text-sm font-semibold underline"
                  >
                    Join video meeting
                  </Link>
                )}
                <Link
                  href={success.managementPath}
                  className="text-sm font-semibold underline"
                >
                  Reschedule or cancel this booking
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="grid overflow-hidden rounded-3xl border border-[#DCE3F5] bg-white shadow-[0_24px_80px_-45px_rgba(0,0,0,.22)] md:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.2fr)]">
            <aside className="border-b border-[#DCE3F5] bg-[#F8FAFF] p-6 md:border-r md:border-b-0 md:p-8">
              <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
                Book a meeting
              </p>
              <p className="mt-6 text-sm font-semibold text-neutral-600">
                {hostName}
              </p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight">
                {title}
              </h1>
              {description && (
                <p className="mt-3 text-sm leading-6 text-neutral-600">
                  {description}
                </p>
              )}
              <div className="mt-7 space-y-3 text-sm text-neutral-700">
                <p className="flex items-center gap-2">
                  <Clock3 className="size-4" />
                  {durationMinutes} minutes
                </p>
                <p className="flex items-start gap-2">
                  <Icon className="mt-0.5 size-4 shrink-0" />
                  {locationLabel}
                </p>
              </div>
              <p className="mt-8 text-xs leading-5 text-neutral-500">
                Choose a date and time, then tell us how to reach you. Times are
                shown in your selected time zone.
              </p>
            </aside>
            <div className="p-6 md:p-8">
              {!slot ? (
                <>
                  <h2 className="text-lg font-bold">Choose a date and time</h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Calendar dates follow the host’s {timezone} schedule.
                  </p>
                  <div className="mt-5 flex flex-col gap-5 lg:flex-row">
                    <div className="rounded-2xl border border-[#E5EBFA] p-2">
                      <Calendar
                        mode="single"
                        selected={
                          selectedDate ? dateObject(selectedDate) : undefined
                        }
                        onSelect={(date) =>
                          setSelectedDate(date ? dateString(date) : null)
                        }
                        disabled={[
                          {
                            before: dateObject(hostToday),
                            after: dateObject(addDays(hostToday, horizonDays)),
                          },
                          ...closedDates.map(dateObject),
                        ]}
                      />
                    </div>
                    <div className="min-w-40 flex-1">
                      <label className="text-xs font-semibold text-neutral-600">
                        Your time zone
                        <select
                          className={inputClass}
                          value={visitorTimezone}
                          onChange={(event) =>
                            setVisitorTimezone(event.target.value)
                          }
                        >
                          {Array.from(
                            new Set([
                              visitorTimezone,
                              timezone,
                              "UTC",
                              "Asia/Kolkata",
                              "Asia/Dubai",
                              "Europe/London",
                              "America/New_York",
                              "America/Los_Angeles",
                              "Australia/Sydney",
                            ]),
                          ).map((zone) => (
                            <option key={zone} value={zone}>
                              {zone}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
                        {!selectedDate && (
                          <p className="text-xs text-neutral-500">
                            Select a date to see available times.
                          </p>
                        )}
                        {loading && (
                          <p className="text-xs text-neutral-500">
                            Loading times…
                          </p>
                        )}
                        {selectedDate && !loading && slots.length === 0 && (
                          <p className="text-xs text-neutral-500">
                            No times available on this date. Try another day.
                          </p>
                        )}
                        {slots.map((item) => (
                          <button
                            key={item.startsAt}
                            type="button"
                            onClick={() => setSlot(item)}
                            className="w-full rounded-xl border border-[#C7D1EE] px-3 py-2.5 text-sm font-semibold hover:border-brand hover:bg-[#F5F8FF]"
                          >
                            {timeLabel(item.startsAt, visitorTimezone)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSlot(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600"
                  >
                    <ArrowLeft className="size-3.5" />
                    Change time
                  </button>
                  <h2 className="mt-4 text-lg font-bold">Your details</h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    <CalendarDays className="mr-1 inline size-3.5" />
                    {new Intl.DateTimeFormat("en-US", {
                      timeZone: visitorTimezone,
                      dateStyle: "full",
                      timeStyle: "short",
                    }).format(new Date(slot.startsAt))}
                  </p>
                  <form onSubmit={submit} className="mt-5 space-y-4">
                    <label className="block text-xs font-semibold">
                      Name *
                      <input
                        required
                        className={`mt-1 ${inputClass}`}
                        value={name}
                        maxLength={120}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="name"
                      />
                    </label>
                    <label className="block text-xs font-semibold">
                      Email *
                      <input
                        required
                        type="email"
                        className={`mt-1 ${inputClass}`}
                        value={email}
                        maxLength={254}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="email"
                      />
                    </label>
                    <label className="block text-xs font-semibold">
                      Phone (optional)
                      <input
                        type="tel"
                        className={`mt-1 ${inputClass}`}
                        value={phone}
                        maxLength={25}
                        onChange={(event) => setPhone(event.target.value)}
                        autoComplete="tel"
                      />
                    </label>
                    {questions.map((question) => (
                      <label
                        key={question.id}
                        className="block text-xs font-semibold"
                      >
                        {question.label}
                        {question.required ? " *" : ""}
                        {question.type === "TEXTAREA" ? (
                          <textarea
                            required={question.required}
                            className="mt-1 min-h-24 w-full rounded-xl border border-[#C7D1EE] p-3 text-sm"
                            value={answers[question.id] ?? ""}
                            onChange={(event) =>
                              setAnswers((current) => ({
                                ...current,
                                [question.id]: event.target.value,
                              }))
                            }
                          />
                        ) : question.type === "SELECT" ? (
                          <select
                            required={question.required}
                            className={`mt-1 ${inputClass}`}
                            value={answers[question.id] ?? ""}
                            onChange={(event) =>
                              setAnswers((current) => ({
                                ...current,
                                [question.id]: event.target.value,
                              }))
                            }
                          >
                            <option value="">Choose one</option>
                            {question.options.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            required={question.required}
                            className={`mt-1 ${inputClass}`}
                            value={answers[question.id] ?? ""}
                            onChange={(event) =>
                              setAnswers((current) => ({
                                ...current,
                                [question.id]: event.target.value,
                              }))
                            }
                          />
                        )}
                      </label>
                    ))}
                    <input
                      aria-hidden="true"
                      tabIndex={-1}
                      autoComplete="off"
                      name="website"
                      value={website}
                      onChange={(event) => setWebsite(event.target.value)}
                      className="absolute -left-[9999px]"
                    />
                    <label className="flex items-start gap-2 text-xs leading-5 text-neutral-600">
                      <input
                        required
                        type="checkbox"
                        checked={privacyAccepted}
                        onChange={(event) =>
                          setPrivacyAccepted(event.target.checked)
                        }
                        className="mt-1"
                      />
                      <span>
                        I acknowledge the{" "}
                        <Link
                          href="/privacy"
                          target="_blank"
                          className="font-semibold underline"
                        >
                          privacy notice
                        </Link>{" "}
                        for this booking.
                      </span>
                    </label>
                    {turnstileSiteKey && (
                      <TurnstileWidget
                        siteKey={turnstileSiteKey}
                        action="meeting_booking"
                        onToken={setTurnstileToken}
                        resetSignal={turnstileReset}
                      />
                    )}
                    <button
                      disabled={submitting}
                      type="submit"
                      className="h-11 w-full rounded-xl bg-brand px-4 text-sm font-bold text-white disabled:opacity-50"
                    >
                      {submitting ? "Booking…" : "Confirm booking"}
                    </button>
                  </form>
                </>
              )}
              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700"
                >
                  {error}
                </p>
              )}
            </div>
          </div>
        )}
        <p className="mt-6 text-center text-[11px] text-neutral-500">
          Booking powered by LeadHub
        </p>
      </div>
    </main>
  );
}
