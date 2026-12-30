import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseScratchDesign, SCRATCH_FONTS_HREF } from "@/lib/scratch-design";
import { CardDesigner } from "@/components/scratch-cards/card-designer";

export const metadata: Metadata = { title: "Design the scratch card" };
export const dynamic = "force-dynamic";

export default async function ScratchDesignPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, membership } = await requireOrg();
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") redirect("/dashboard");
  const { id } = await params;
  const campaign = await prisma.scratchCardCampaign.findFirst({ where: { id, organizationId: organization.id } });
  if (!campaign) notFound();
  return (
    <div className="max-w-6xl space-y-6 pb-10">
      <div>
        <Link href={`/dashboard/scratch-cards/${campaign.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:underline"><ChevronLeft className="size-4" /> {campaign.name}</Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">Design the card</h1>
        <p className="mt-1 text-xs text-neutral-600">Pick a starting look, then change colours, font, layout and pictures. The preview is what customers see.</p>
      </div>
      {/* Every font is shown in the font picker, so all of them load here. */}
      <link rel="stylesheet" href={SCRATCH_FONTS_HREF} precedence="default" />
      <CardDesigner
        campaignId={campaign.id}
        organizationName={organization.name}
        headline={campaign.headline}
        prize={campaign.prize}
        theme={campaign.theme}
        initialDesign={parseScratchDesign(campaign.design)}
        backgroundFileId={campaign.backgroundFileId}
        logoFileId={campaign.logoFileId}
      />
    </div>
  );
}
