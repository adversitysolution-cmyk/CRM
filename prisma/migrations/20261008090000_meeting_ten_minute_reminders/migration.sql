ALTER TABLE "MeetingBooking"
  ADD COLUMN "reminder10mClaimedAt" TIMESTAMP(3),
  ADD COLUMN "reminder10mGuestSentAt" TIMESTAMP(3),
  ADD COLUMN "reminder10mHostSentAt" TIMESTAMP(3),
  ADD COLUMN "reminder10mSentAt" TIMESTAMP(3),
  ADD COLUMN "hostPresentAt" TIMESTAMP(3);
