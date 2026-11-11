import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { leadFormDefinitionSchema } from "@/lib/lead-form-definition";
import { normalizeStaffRef } from "@/lib/staff-code";
import { PublicLeadForm } from "@/components/forms/public-lead-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact form" };

export default async function PublicFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ qr?: string; ref?: string }>;
}) {
  const { id } = await params;
  const { qr, ref } = await searchParams;
  const form = await prisma.leadForm.findUnique({
    where: { id },
    select: {
      id: true,
      kind: true,
      status: true,
      deletedAt: true,
      askStaffId: true,
      definition: true,
      assets: { select: { kind: true } },
      source: { select: { active: true } },
      organization: { select: { name: true, subscriptionStatus: true } },
    },
  });
  if (
    !form ||
    form.deletedAt ||
    form.status !== "PUBLISHED" ||
    !form.source.active ||
    form.organization.subscriptionStatus === "SUSPENDED"
  )
    notFound();
  const parsed = leadFormDefinitionSchema.safeParse(form.definition);
  if (!parsed.success) notFound();
  const hasLogo = form.assets.some((asset) => asset.kind === "LOGO");
  const hasHero = form.assets.some((asset) => asset.kind === "HERO");
  const hasInline = form.assets.some((asset) => asset.kind === "INLINE");
  return (
    <PublicLeadForm
      formId={form.id}
      staffRef={normalizeStaffRef(ref) ?? undefined}
      askStaffId={form.askStaffId}
      qrCode={typeof qr === "string" && /^[a-z0-9]{4,40}$/.test(qr) ? qr : undefined}
      kind={form.kind}
      organizationName={form.organization.name}
      definition={parsed.data}
      logoUrl={hasLogo ? `/api/forms/public-assets/${form.id}/logo` : undefined}
      heroUrl={hasHero ? `/api/forms/public-assets/${form.id}/hero` : undefined}
      inlineUrl={
        hasInline ? `/api/forms/public-assets/${form.id}/inline` : undefined
      }
      turnstileSiteKey={
        parsed.data.spamProtection === "TURNSTILE"
          ? process.env.TURNSTILE_SITE_KEY
          : undefined
      }
    />
  );
}
