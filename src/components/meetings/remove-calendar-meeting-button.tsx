"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelHostedBooking } from "@/actions/meeting-bookings";
import { setMeetingStatus } from "@/actions/meetings";

export function RemoveCalendarMeetingButton({
  id,
  source,
  upcoming,
}: {
  id: string;
  source: "booking" | "manual";
  upcoming: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <div className="mt-2">
      <button
        type="button"
        disabled={pending}
        className="text-xs font-semibold text-red-700 underline disabled:opacity-50"
        onClick={() => {
          const message = upcoming && source === "booking"
            ? "Cancel this booking and remove it from your calendar? The guest will be notified."
            : upcoming
              ? "Cancel this meeting and remove it from your calendar?"
              : "Remove this meeting from your calendar? Its history will be kept.";
          if (!window.confirm(message)) return;
          setError("");
          startTransition(async () => {
            const result = source === "booking"
              ? await cancelHostedBooking(id)
              : await setMeetingStatus(id, "CANCELLED");
            if (!result.ok) {
              setError(result.message ?? "Could not remove the meeting.");
              return;
            }
            if (source === "booking" && upcoming && result.data?.emailSent === false)
              setError("Meeting canceled, but the guest notification could not be sent.");
            router.refresh();
          });
        }}
      >
        {pending ? "Removing…" : upcoming ? "Cancel meeting" : "Remove from calendar"}
      </button>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
