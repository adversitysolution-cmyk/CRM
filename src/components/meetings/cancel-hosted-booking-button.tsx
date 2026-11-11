"use client";

import * as React from "react";
import { toast } from "sonner";
import { cancelHostedBooking } from "@/actions/meeting-bookings";

export function CancelHostedBookingButton({
  bookingId,
}: {
  bookingId: string;
}) {
  const [pending, startTransition] = React.useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (
          !window.confirm(
            "Cancel this meeting? The guest will be notified by email if delivery is available.",
          )
        )
          return;
        startTransition(async () => {
          const result = await cancelHostedBooking(bookingId);
          if (result.ok)
            toast.success(
              result.data?.emailSent
                ? "Booking canceled; guest notified"
                : "Booking canceled, but guest email was not sent",
            );
          else toast.error(result.message ?? "Could not cancel booking");
        });
      }}
      className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
    >
      {pending ? "Canceling…" : "Cancel meeting"}
    </button>
  );
}
