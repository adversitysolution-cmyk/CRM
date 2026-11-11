"use client";

import * as React from "react";
import { CheckCircle2 } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { addDays } from "@/lib/timezone";

type Slot = { startsAt: string; endsAt: string };

function localDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
function dateObject(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function ManageMeetingBooking({
  token,
  organizationName,
  meetingName,
  hostName,
  guestName,
  initialStatus,
  initialStartsAt,
  initialEndsAt,
  timezone,
  hostToday,
  horizonDays,
  canReschedule,
  locationType,
  locationDetails,
  justBooked = false,
}: {
  token: string;
  organizationName: string;
  meetingName: string;
  hostName: string;
  guestName: string;
  initialStatus: "CONFIRMED" | "CANCELLED" | "COMPLETED";
  initialStartsAt: string;
  initialEndsAt: string;
  timezone: string;
  hostToday: string;
  horizonDays: number;
  canReschedule: boolean;
  locationType: "VIDEO" | "PHONE" | "IN_PERSON" | "EXTERNAL_LINK";
  locationDetails: string;
  justBooked?: boolean;
}) {
  const [status, setStatus] = React.useState(initialStatus);
  const [startsAt, setStartsAt] = React.useState(initialStartsAt);
  const [endsAt, setEndsAt] = React.useState(initialEndsAt);
  const [date, setDate] = React.useState<string | null>(null);
  const [slots, setSlots] = React.useState<Slot[]>([]);
  const [slot, setSlot] = React.useState<Slot | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    setLoading(true);
    setSlot(null);
    setSlots([]);
    setError("");
    fetch(`/api/bookings/manage/${token}?date=${date}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const result = (await response.json()) as {
          slots?: Slot[];
          message?: string;
        };
        if (!response.ok)
          throw new Error(result.message ?? "Could not load times");
        setSlots(result.slots ?? []);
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
  }, [date, token]);

  async function change(action: "cancel" | "reschedule") {
    if (pending || (action === "reschedule" && (!date || !slot))) return;
    if (
      action === "cancel" &&
      !window.confirm("Cancel this meeting? The host will be notified.")
    )
      return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/bookings/manage/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "cancel"
            ? { action }
            : { action, date, startsAt: slot?.startsAt },
        ),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        message?: string;
        startsAt?: string;
        endsAt?: string;
        emailSent?: boolean;
      };
      if (!response.ok || !result.ok) {
        setError(result.message ?? "Could not update booking");
        return;
      }
      if (action === "cancel") setStatus("CANCELLED");
      if (action === "reschedule" && result.startsAt)
        setStartsAt(result.startsAt);
      if (action === "reschedule" && result.endsAt)
        setEndsAt(result.endsAt);
      setDate(null);
      setSlot(null);
      setMessage(
        `${action === "cancel" ? "Booking canceled" : "Booking rescheduled"}.${result.emailSent ? " A confirmation email was sent." : " Please save this update; email delivery is unavailable."}`,
      );
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const active = status === "CONFIRMED" && new Date(startsAt) > new Date();
  const videoJoinAvailable =
    status === "CONFIRMED" &&
    locationType === "VIDEO" &&
    new Date(endsAt).getTime() + 60 * 60_000 >= Date.now();
  const when = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(startsAt));
  return (
    <main className="min-h-screen bg-[#F5F8FF] px-4 py-10 text-foreground">
      <div className="mx-auto max-w-2xl space-y-5">
        <p className="text-sm font-bold">{organizationName}</p>
        <div className="rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-sm sm:p-8">
          {justBooked && status === "CONFIRMED" && (
            <CheckCircle2 className="mx-auto mb-4 size-12 text-emerald-600" aria-hidden />
          )}
          <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">
            {justBooked && status === "CONFIRMED" ? "Booking confirmed" : "Manage booking"}
          </p>
          <h1 className="mt-3 text-2xl font-extrabold">
            {justBooked && status === "CONFIRMED" ? "Your meeting is booked" : meetingName}
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            {guestName} with {hostName}
          </p>
          <p className="mt-5 rounded-xl bg-[#F5F8FF] p-4 text-sm font-semibold">
            {when}
          </p>
          <p className="mt-3 text-xs text-neutral-600">
            Status: {status.toLowerCase()}
          </p>
          {status === "CONFIRMED" && (
            <p className="mt-2 text-sm text-neutral-700">
              {locationType === "PHONE" ? (
                "The host will call you."
              ) : locationType === "IN_PERSON" ? (
                `Location: ${locationDetails}`
              ) : locationType === "EXTERNAL_LINK" ? (
                <a
                  href={locationDetails}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline"
                >
                  Open meeting link
                </a>
              ) : (
                "Video call"
              )}
            </p>
          )}
          {message && (
            <p
              role="status"
              className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
            >
              {message}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}
          {(active || videoJoinAvailable) && (
            <div className="mt-6 flex flex-wrap gap-3">
              {videoJoinAvailable && (
                <a
                  href={`/book/manage/${token}/join`}
                  className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Join video meeting
                </a>
              )}
              {active && canReschedule && (
                <button
                  type="button"
                  onClick={() => setDate(date ? null : hostToday)}
                  className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white"
                >
                  {date ? "Close times" : "Reschedule"}
                </button>
              )}
              {active && <button
                type="button"
                disabled={pending}
                onClick={() => change("cancel")}
                className="rounded-xl border border-[#C7D1EE] px-4 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50"
              >
                Cancel booking
              </button>}
            </div>
          )}
        </div>
        {active && canReschedule && date && (
          <div className="rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-lg font-bold">Choose a new time</h2>
            <p className="mt-1 text-xs text-neutral-600">
              Dates and times use the host’s {timezone} time zone.
            </p>
            <div className="mt-4 flex flex-col gap-5 sm:flex-row">
              <Calendar
                mode="single"
                selected={dateObject(date)}
                onSelect={(next) => setDate(next ? localDate(next) : null)}
                disabled={{
                  before: dateObject(hostToday),
                  after: dateObject(addDays(hostToday, horizonDays)),
                }}
              />
              <div className="max-h-80 min-w-40 flex-1 space-y-2 overflow-y-auto">
                {loading && (
                  <p className="text-sm text-neutral-500">Loading times…</p>
                )}
                {!loading && slots.length === 0 && (
                  <p className="text-sm text-neutral-500">
                    No times available on this date.
                  </p>
                )}
                {slots.map((option) => (
                  <button
                    key={option.startsAt}
                    type="button"
                    onClick={() => setSlot(option)}
                    className={`block w-full rounded-xl border px-3 py-2 text-sm font-semibold ${slot?.startsAt === option.startsAt ? "border-brand bg-[#F5F8FF]" : "border-[#C7D1EE]"}`}
                  >
                    {new Intl.DateTimeFormat("en-US", {
                      timeZone: timezone,
                      hour: "numeric",
                      minute: "2-digit",
                    }).format(new Date(option.startsAt))}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              disabled={!slot || pending}
              onClick={() => change("reschedule")}
              className="mt-5 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              Confirm new time
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
