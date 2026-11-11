ALTER TABLE "MeetingBooking"
  ADD COLUMN "locationType" "MeetingLocationType",
  ADD COLUMN "locationDetails" TEXT,
  ADD COLUMN "reminder24hClaimedAt" TIMESTAMP(3),
  ADD COLUMN "reminder24hSentAt" TIMESTAMP(3),
  ADD COLUMN "reminder1hClaimedAt" TIMESTAMP(3),
  ADD COLUMN "reminder1hSentAt" TIMESTAMP(3);

UPDATE "MeetingBooking" AS booking
SET "locationType" = meeting_type."locationType",
    "locationDetails" = meeting_type."locationDetails"
FROM "MeetingType" AS meeting_type
WHERE booking."meetingTypeId" = meeting_type.id;

CREATE INDEX "MeetingBooking_status_startsAt_idx"
  ON "MeetingBooking"("status", "startsAt");
