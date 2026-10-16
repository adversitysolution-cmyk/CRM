import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireNonTelecaller, requireOrg } from "@/lib/auth";
import { parseLeadFormDefinition } from "@/lib/lead-form-definition";
import QRCode from "qrcode";
import { campaignPublicBase } from "@/lib/campaign-delivery";
import { loadCatalogue } from "@/lib/product-finder-service";
import { LeadFormBuilder } from "@/components/forms/lead-form-builder";

export const metadata: Metadata = { title: "Form builder" };

export default async function FormBuilderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { organization, membership } = await requireOrg();
  requireNonTelecaller(membership);
  if (membership.role !== "OWNER" && membership.role !== "ADMIN")
    redirect("/dashboard/leads");
  const { id } = await params;
  const form = await prisma.leadForm.findFirst({
    where: { id, organizationId: organization.id, deletedAt: null },
    select: {
      id: true,
      name: true,
      kind: true,
      status: true,
      definition: true,
      destination: true,
      productTypeId: true,
      assets: { select: { kind: true, createdAt: true } },
      source: { select: { id: true, name: true, pipelineId: true } },
    },
  });
  if (!form) notFound();
  const pipelines = await prisma.pipeline.findMany({
    where: { organizationId: organization.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true, name: true, isDefault: true },
  });
  // For the "where do answers go" and QR settings: the product types and what each could ask, and this form's QR code if it has one.
  const [catalogue, channel] = await Promise.all([
    loadCatalogue(organization.id),
    prisma.qrChannel.findFirst({
      where: { formId: form.id, organizationId: organization.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, code: true, status: true, scanDays: { select: { scans: true } } },
    }),
  ]);
  const link = channel ? `${campaignPublicBase()}/q/${channel.code}` : "";
  const [qrSvg, qrPng] = channel
    ? await Promise.all([
        QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0B1020", light: "#FFFFFF" } }),
        QRCode.toDataURL(link, { width: 1200, margin: 2, errorCorrectionLevel: "M" }),
      ])
    : ["", ""];
  return (
    <LeadFormBuilder
      routing={{
        destination: form.destination,
        productTypeId: form.productTypeId,
        types: catalogue.types,
        questionsByType: Object.fromEntries(catalogue.questionnaire.map((type) => [type.id, type.questions])),
        published: form.status === "PUBLISHED",
        qr: channel ? { channelId: channel.id, status: channel.status, link, svg: qrSvg, png: qrPng, scans: channel.scanDays.reduce((sum, day) => sum + day.scans, 0) } : null,
      }}
      form={{
        id: form.id,
        name: form.name,
        kind: form.kind,
        status: form.status,
        sourceId: form.source.id,
        sourceName: form.source.name,
      }}
      pipelines={pipelines}
      initialPipelineId={form.source.pipelineId ?? ""}
      initial={parseLeadFormDefinition(
        form.definition,
        form.kind,
        organization.name,
      )}
      initialAssets={form.assets.map((asset) => ({
        kind: asset.kind,
        version: asset.createdAt.getTime(),
      }))}
      turnstileReady={Boolean(
        process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY,
      )}
    />
  );
}
