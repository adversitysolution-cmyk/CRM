import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireOrg } from "@/lib/auth";
import { MeetingTypeEditor } from "@/components/meetings/meeting-type-editor";

export const metadata: Metadata = { title: "Create meeting type" };

export default async function NewMeetingTypePage() {
  const { membership } = await requireOrg();
  if (!membership.canHostMeetings)
    redirect("/dashboard");
  return <MeetingTypeEditor />;
}
