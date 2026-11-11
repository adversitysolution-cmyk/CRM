import type { Metadata } from "next";
import { CreditCard, IndianRupee, ReceiptText } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { prisma } from "@/lib/db";
import { formatINR } from "@/lib/currency";
import {
  createSubscriptionInvoice,
  markSubscriptionInvoicePaid,
} from "@/actions/billing";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Payments" };
export default async function PaymentsPage() {
  const [orgs, invoices] = await Promise.all([
    prisma.organization.findMany({ orderBy: { name: "asc" }, include: { planDefinition: { select: { name: true } }, planVersion: { select: { priceMonthly: true } } } }),
    prisma.subscriptionInvoice.findMany({
      include: { organization: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  const due = invoices.filter(
    (i) => i.status !== "PAID" && i.status !== "CANCELLED",
  );
  const paid = invoices.filter((i) => i.status === "PAID");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold text-neutral-950">
          Subscriptions &amp; payments
        </h1>
        <p className="mt-1 text-xs text-neutral-600">
          Issue renewals, verify reported payments and monitor client expiry.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          icon={CreditCard}
          label="Active clients"
          value={orgs.filter((o) => o.subscriptionStatus === "ACTIVE").length}
        />
        <Stat
          icon={ReceiptText}
          label="Invoices awaiting payment"
          value={due.length}
        />
        <Stat
          icon={IndianRupee}
          label="Verified revenue"
          value={formatINR(paid.reduce((s, i) => s + Number(i.amount), 0))}
        />
      </div>
      <form
        action={createSubscriptionInvoice}
        className="grid gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 sm:grid-cols-4"
      >
        <select
          name="organizationId"
          required
          className="h-10 rounded-lg border bg-white px-3 text-xs text-foreground"
        >
          <option value="">Select client</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} · {o.planDefinition?.name ?? o.plan}
              {o.planVersion?.priceMonthly ? ` · plan list price ${formatINR(Number(o.planVersion.priceMonthly), { maximumFractionDigits: 0 })} a month` : ""}
              {o.subscriptionAmount ? ` · currently ${formatINR(Number(o.subscriptionAmount), { maximumFractionDigits: 0 })}` : ""}
            </option>
          ))}
        </select>
        <input
          name="amount"
          type="number"
          min="1"
          step="0.01"
          required
          placeholder="Renewal amount"
          className="h-10 rounded-lg border px-3 text-xs text-foreground"
        />
        <input
          name="days"
          type="number"
          min="1"
          max="730"
          defaultValue="365"
          required
          className="h-10 rounded-lg border px-3 text-xs text-foreground"
        />
        <Button
          type="submit"
          pendingText="Issuing…"
          className="h-10 rounded-lg bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"
        >
          Issue renewal invoice
        </Button>
      </form>
      <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white">
        <div className="p-5">
          <h2 className="text-sm font-bold">Client subscriptions</h2>
          <p className="mt-1 text-[10px] text-neutral-500">
            Current package, renewal value and time remaining for every client.
          </p>
        </div>
        {orgs.map((org) => {
          const days = org.subscriptionEndsAt
            ? Math.ceil(
                (org.subscriptionEndsAt.getTime() - Date.now()) / 86_400_000,
              )
            : null;
          return (
            <div
              key={org.id}
              className="grid gap-3 border-t border-[#E5EBFA] p-4 sm:grid-cols-5 sm:items-center"
            >
              <div>
                <p className="text-xs font-bold text-foreground">{org.name}</p>
                <p className="text-[10px] text-neutral-500">{org.companyType}</p>
              </div>
              <p className="text-xs font-bold">{org.plan}</p>
              <p className="text-xs font-bold">
                {org.subscriptionAmount
                  ? formatINR(Number(org.subscriptionAmount))
                  : "Not set"}
              </p>
              <div>
                <p className="text-xs font-semibold">
                  {org.subscriptionEndsAt
                    ? org.subscriptionEndsAt.toLocaleDateString("en-IN")
                    : "Not configured"}
                </p>
                <p
                  className={`text-[10px] ${days !== null && days <= 10 ? "font-semibold text-rose-600" : "text-neutral-500"}`}
                >
                  {days === null
                    ? "No renewal date"
                    : days < 0
                      ? `${Math.abs(days)} days overdue`
                      : `${days} days remaining`}
                </p>
              </div>
              <span
                className={`w-fit rounded-full px-2 py-1 text-[9px] font-bold ${org.subscriptionStatus === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : org.subscriptionStatus === "PAST_DUE" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}
              >
                {org.subscriptionStatus.replaceAll("_", " ")}
              </span>
            </div>
          );
        })}
        {!orgs.length && (
          <p className="border-t p-8 text-center text-xs text-neutral-500">
            No clients yet.
          </p>
        )}
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white">
        <div className="p-5">
          <h2 className="text-sm font-bold">Invoice ledger</h2>
        </div>
        {invoices.map((i) => (
          <div
            key={i.id}
            className="grid gap-3 border-t border-[#E5EBFA] p-4 sm:grid-cols-5 sm:items-center"
          >
            <div>
              <p className="text-xs font-bold">{i.organization.name}</p>
              <p className="text-[10px] text-neutral-500">{i.number}</p>
            </div>
            <p className="text-xs font-bold">{i.plan}</p>
            <p className="text-xs font-bold">{formatINR(Number(i.amount))}</p>
            <div>
              <p className="text-xs font-semibold">
                {i.status.replaceAll("_", " ")}
              </p>
              {i.paymentReference && (
                <p className="text-[10px] text-neutral-500">
                  Ref: {i.paymentReference}
                </p>
              )}
            </div>
            {i.status === "PAYMENT_REPORTED" ? (
              <form action={markSubscriptionInvoicePaid}>
                <input type="hidden" name="invoiceId" value={i.id} />
                <Button
                  type="submit"
                  pendingText="Verifying…"
                  className="h-8 rounded-lg bg-brand px-3 py-2 text-[10px] font-bold text-white hover:bg-brand-700"
                >
                  Verify &amp; activate
                </Button>
              </form>
            ) : i.status === "PAID" ? (
              <p className="text-[10px] text-emerald-700">
                Paid {i.paidAt?.toLocaleDateString("en-IN")}
              </p>
            ) : (
              <p className="text-[10px] text-neutral-500">
                {i.status === "DUE" ? "Awaiting client payment" : "Closed"}
              </p>
            )}
          </div>
        ))}
        {!invoices.length && (
          <p className="border-t p-8 text-center text-xs text-neutral-500">
            No subscription invoices yet.
          </p>
        )}
      </div>
    </div>
  );
}
function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
      <Icon className="size-4 text-neutral-500" />
      <p className="mt-3 text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
    </div>
  );
}
