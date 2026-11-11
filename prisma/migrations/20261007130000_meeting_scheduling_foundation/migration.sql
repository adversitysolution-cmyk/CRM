ALTER TABLE "Membership"
  ADD COLUMN "canHostMeetings" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "meetingTimezone" TEXT NOT NULL DEFAULT 'UTC';

CREATE TYPE "MeetingBookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED', 'COMPLETED');
CREATE TYPE "MeetingLocationType" AS ENUM ('VIDEO', 'PHONE', 'IN_PERSON', 'EXTERNAL_LINK');

CREATE TABLE "MeetingType" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "hostId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "durationMinutes" INTEGER NOT NULL DEFAULT 30,
  "bufferMinutes" INTEGER NOT NULL DEFAULT 0,
  "minimumNoticeHours" INTEGER NOT NULL DEFAULT 24,
  "bookingHorizonDays" INTEGER NOT NULL DEFAULT 30,
  "locationType" "MeetingLocationType" NOT NULL DEFAULT 'VIDEO',
  "locationDetails" TEXT,
  "questions" JSONB NOT NULL DEFAULT '[]',
  "isActive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MeetingType_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MeetingType_organizationId_slug_key" ON "MeetingType"("organizationId", "slug");
CREATE INDEX "MeetingType_organizationId_hostId_isActive_idx" ON "MeetingType"("organizationId", "hostId", "isActive");
ALTER TABLE "MeetingType" ADD CONSTRAINT "MeetingType_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MeetingType" ADD CONSTRAINT "MeetingType_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "MeetingBooking" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "meetingTypeId" TEXT NOT NULL,
  "hostId" TEXT NOT NULL,
  "leadId" TEXT,
  "meetingId" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "guestName" TEXT NOT NULL,
  "guestEmail" TEXT NOT NULL,
  "guestPhone" TEXT,
  "answers" JSONB NOT NULL DEFAULT '{}',
  "status" "MeetingBookingStatus" NOT NULL DEFAULT 'CONFIRMED',
  "cancellationTokenHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MeetingBooking_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MeetingBooking_meetingId_key" ON "MeetingBooking"("meetingId");
CREATE UNIQUE INDEX "MeetingBooking_cancellationTokenHash_key" ON "MeetingBooking"("cancellationTokenHash");
CREATE INDEX "MeetingBooking_organizationId_hostId_startsAt_idx" ON "MeetingBooking"("organizationId", "hostId", "startsAt");
CREATE INDEX "MeetingBooking_organizationId_leadId_idx" ON "MeetingBooking"("organizationId", "leadId");
ALTER TABLE "MeetingBooking" ADD CONSTRAINT "MeetingBooking_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MeetingBooking" ADD CONSTRAINT "MeetingBooking_meetingTypeId_fkey" FOREIGN KEY ("meetingTypeId") REFERENCES "MeetingType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MeetingBooking" ADD CONSTRAINT "MeetingBooking_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MeetingBooking" ADD CONSTRAINT "MeetingBooking_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MeetingBooking" ADD CONSTRAINT "MeetingBooking_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "MeetingAvailability" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "membershipId" TEXT NOT NULL,
  "dayOfWeek" INTEGER NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "endMinute" INTEGER NOT NULL,
  CONSTRAINT "MeetingAvailability_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MeetingAvailability_valid_day" CHECK ("dayOfWeek" BETWEEN 0 AND 6),
  CONSTRAINT "MeetingAvailability_valid_window" CHECK ("startMinute" BETWEEN 0 AND 1439 AND "endMinute" BETWEEN 1 AND 1440 AND "startMinute" < "endMinute")
);
CREATE UNIQUE INDEX "MeetingAvailability_membershipId_dayOfWeek_startMinute_endMinute_key" ON "MeetingAvailability"("membershipId", "dayOfWeek", "startMinute", "endMinute");
CREATE INDEX "MeetingAvailability_organizationId_membershipId_dayOfWeek_idx" ON "MeetingAvailability"("organizationId", "membershipId", "dayOfWeek");
ALTER TABLE "MeetingAvailability" ADD CONSTRAINT "MeetingAvailability_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MeetingAvailability" ADD CONSTRAINT "MeetingAvailability_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MeetingDateException" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "membershipId" TEXT NOT NULL,
  "localDate" TEXT NOT NULL,
  "windows" JSONB NOT NULL DEFAULT '[]',
  CONSTRAINT "MeetingDateException_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MeetingDateException_membershipId_localDate_key" ON "MeetingDateException"("membershipId", "localDate");
CREATE INDEX "MeetingDateException_organizationId_membershipId_localDate_idx" ON "MeetingDateException"("organizationId", "membershipId", "localDate");
ALTER TABLE "MeetingDateException" ADD CONSTRAINT "MeetingDateException_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MeetingDateException" ADD CONSTRAINT "MeetingDateException_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
