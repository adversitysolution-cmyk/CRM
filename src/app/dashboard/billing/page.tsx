import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  CreditCard,
  ReceiptIndianRupee,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatINR } from "@/lib/currency";
import { reportSubscriptionPayment } from "@/actions/billing";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Plan & billing" };
export default async function BillingPage() {
  const { organization, membership } = await requireOrg();
  if (membership.role !== "OWNER") redirect("/dashboard");
  const invoices = await prisma.subscriptionInvoice.findMany({
    where: { organizationId: organization.id },
    orderBy: { createdAt: "desc" },
  });
  const days = organization.subscriptionEndsAt
    ? Math.ceil(
        (organization.subscriptionEndsAt.getTime() - Date.now()) / 86_400_000,
      )
    : null;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
          Owner billing
        </p>
        <h1 className="mt-1 text-3xl font-extrabold text-neutral-950">
          Plan &amp; subscription
        </h1>
        <p className="mt-1 text-xs text-neutral-600">
          Review renewal dates, invoices and verified payments.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card
          icon={CreditCard}
          label="Current plan"
          value={organization.plan}
        />
        <Card
          icon={CalendarDays}
          label="Renewal"
          value={
            organization.subscriptionEndsAt
              ? organization.subscriptionEndsAt.toLocaleDateString("en-IN")
              : "Not configured"
          }
          note={
            days === null
              ? "Contact LeadHub"
              : days < 0
                ? "Expired"
                : `${days} days remaining`
          }
        />
        <Card
          icon={ReceiptIndianRupee}
          label="Agreed amount"
          value={
            organization.subscriptionAmount
              ? formatINR(Number(organization.subscriptionAmount))
              : "Not configured"
          }
        />
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white">
        <div className="p-5">
          <h2 className="text-sm font-bold">Invoices and renewals</h2>
        </div>
        {invoices.map((i) => (
          <div
            key={i.id}
            className="grid gap-3 border-t border-[#E5EBFA] p-5 sm:grid-cols-4 sm:items-center"
          >
            <div>
              <p className="text-xs font-bold">{i.number}</p>
              <p className="text-[10px] text-neutral-500">
                {i.plan} · due {i.dueAt.toLocaleDateString("en-IN")}
              </p>
            </div>
            <p className="text-sm font-extrabold">
              {formatINR(Number(i.amount))}
            </p>
            <span className="text-xs font-semibold">
              {i.status.replaceAll("_", " ")}
            </span>
            {i.status === "DUE" && (
              <form action={reportPayment} className="flex gap-2">
                <input type="hidden" name="invoiceId" value={i.id} />
                <input
                  name="reference"
                  required
                  placeholder="Payment reference"
                  className="h-9 min-w-0 rounded-lg border px-2 text-xs text-foreground"
                />
                <Button
                  type="submit"
                  pendingText="Reporting…"
                  className="h-9 rounded-lg bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  Report paid
                </Button>
              </form>
            )}
            {i.status === "PAID" && (
              <CheckCircle2 className="size-5 text-emerald-600" />
            )}
          </div>
        ))}
        {!invoices.length && (
          <p className="border-t p-8 text-center text-xs text-neutral-500">
            No invoices have been issued.
          </p>
        )}
      </div>
    </div>
  );
}
function Card({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
      <Icon className="size-4 text-neutral-500" />
      <p className="mt-3 text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-xl font-extrabold">{value}</p>
      {note && <p className="mt-1 text-[10px] text-neutral-500">{note}</p>}
    </div>
  );
}

async function reportPayment(formData: FormData) {
  "use server";
  await reportSubscriptionPayment(undefined, formData);
}
