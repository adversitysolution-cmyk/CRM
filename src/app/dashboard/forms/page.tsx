import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { format } from "date-fns";
import { prisma } from "@/lib/db";
import { requireNonTelecaller, requireOrg } from "@/lib/auth";
import { CreateLeadFormDialog } from "@/components/forms/create-lead-form-dialog";
import { FormsList, type FormRow } from "@/components/forms/forms-list";
import { listProductTypes } from "@/lib/queries/products";
import { getSourceLeadStats } from "@/lib/queries/waiting-leads";

export const metadata: Metadata = { title: "Forms" };

export default async function FormsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { organization, membership } = await requireOrg();
  requireNonTelecaller(membership);
  if (membership.role !== "OWNER" && membership.role !== "ADMIN")
    redirect("/dashboard/leads");
  const { type } = await searchParams;
  const filter =
    type === "LEAD_CAPTURE" || type === "SIGNUP" || type === "UNSUBSCRIBE"
      ? type
      : undefined;
  const forms = await prisma.leadForm.findMany({
    where: { organizationId: organization.id, deletedAt: null },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      kind: true,
      status: true,
      updatedAt: true,
      destination: true,
      qrChannels: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 },
      source: { select: { id: true, name: true } },
      _count: { select: { submissions: true } },
    },
  });
  const confirmedCounts = forms.length
    ? await prisma.leadFormSubmission.groupBy({
        by: ["formId"],
        where: { formId: { in: forms.map((form) => form.id) }, status: "CONFIRMED" },
        _count: { _all: true },
      })
    : [];
  const confirmedByForm = new Map(confirmedCounts.map((row) => [row.formId, row._count._all]));
  const productTypes = await listProductTypes(organization.id);
  const leadStats = await getSourceLeadStats(organization.id, organization.timezone, forms.map((form) => form.source.id));
  const rows: FormRow[] = forms.map((form) => ({
    id: form.id,
    name: form.name,
    kind: form.kind,
    status: form.status,
    sourceId: form.source.id,
    sourceName: form.source.name,
    destination: form.destination,
    hasQr: form.qrChannels.length > 0,
    stats: leadStats.get(form.source.id) ?? { total: 0, today: 0, last7: 0, last30: 0, waiting: 0 },
    updatedLabel: format(form.updatedAt, "d MMM yyyy"),
    count: form.kind === "LEAD_CAPTURE" ? form._count.submissions : (confirmedByForm.get(form.id) ?? 0),
  }));
  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-[#DDE5F7] pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Reach / Forms</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground">Forms</h1>
          <p className="mt-1 text-sm text-neutral-600">Build branded forms that connect directly to your LeadHub sources and leads.</p>
        </div>
        <CreateLeadFormDialog types={productTypes} />
      </header>
      <FormsList forms={rows} initialType={filter ?? ""} types={productTypes} />
    </div>
  );
}
