import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireOrg } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { meetingTypeInputSchema } from "@/lib/meeting-type-definition";
import { MeetingTypeEditor } from "@/components/meetings/meeting-type-editor";

export const metadata: Metadata = { title: "Edit meeting type" };

export default async function EditMeetingTypePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { organization, membership } = await requireOrg();
  if (!membership.canHostMeetings)
    redirect("/dashboard");
  const { id } = await params;
  const type = await prisma.meetingType.findFirst({
    where: { id, organizationId: organization.id, hostId: membership.userId },
  });
  if (!type) notFound();
  const parsed = meetingTypeInputSchema.safeParse({
    ...type,
    questions: type.questions,
  });
  if (!parsed.success) notFound();
  return (
    <MeetingTypeEditor
      id={type.id}
      initial={parsed.data}
      published={type.isActive}
      publicPath={`/book/${organization.id}/${type.slug}`}
    />
  );
}
