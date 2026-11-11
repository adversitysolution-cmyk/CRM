import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BarChart3,
  Download,
  FileText,
  Mail,
  MailCheck,
  MousePointerClick,
  Send,
  TriangleAlert,
  UserMinus,
  Users,
} from "lucide-react";
import { requireOrg, requireNonTelecaller } from "@/lib/auth";
import { formatDateInZone, formatInZone } from "@/lib/timezone";
import { getReachStatistics, rate } from "@/lib/queries/reach-statistics";

export const metadata: Metadata = { title: "Reach statistics" };

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : "";
}
function percent(value: number) {
  return `${value.toFixed(1)}%`;
}
function metric(label: string, value: number, note: string, Icon: typeof Mail) {
  return (
    <div
      className="rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs sm:p-5"
      key={label}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-neutral-600">
        <span>{label}</span>
        <Icon className="size-4 text-neutral-500" />
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground">
        {value.toLocaleString()}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-neutral-500">
        {note}
      </p>
    </div>
  );
}

export default async function ReachStatisticsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const { organization, membership } = await requireOrg();
  requireNonTelecaller(membership);
  if (membership.role !== "OWNER" && membership.role !== "ADMIN")
    redirect("/dashboard/leads");
  const params = await searchParams;
  const today = formatDateInZone(new Date(), organization.timezone);
  const defaultFrom = new Date(`${today}T00:00:00Z`);
  defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 29);
  const rawFrom = one(params.from);
  const rawTo = one(params.to);
  const from =
    params.from === undefined
      ? defaultFrom.toISOString().slice(0, 10)
      : validDate(rawFrom);
  const to = params.to === undefined ? today : validDate(rawTo);
  const campaignId = one(params.campaign).slice(0, 100);
  const formId = one(params.form).slice(0, 100);
  const invalidRange = Boolean(from && to && from > to);
  const filters = {
    from: invalidRange ? undefined : from || undefined,
    to: invalidRange ? undefined : to || undefined,
    campaignId: campaignId || undefined,
    formId: formId || undefined,
  };
  const data = invalidRange
    ? null
    : await getReachStatistics(organization.id, organization.timezone, filters);
  const query = new URLSearchParams({ from, to });
  if (campaignId) query.set("campaign", campaignId);
  if (formId) query.set("form", formId);
  const exportHref = (type: "campaigns" | "forms") =>
    `/dashboard/reach/statistics/export?${query}&type=${type}`;

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-12">
      <header className="border-b border-[#DDE5F7] pb-6">
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">
          <BarChart3 className="size-4" /> Reach
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
          Statistics
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Track email campaign performance and form responses in one place.
        </p>
      </header>
      <form
        action="/dashboard/reach/statistics"
        className="grid gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xs sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto] xl:items-end"
      >
        <label className="space-y-1.5 text-xs font-semibold text-neutral-700">
          From
          <input
            name="from"
            type="date"
            defaultValue={from}
            max={to || undefined}
            className="h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm font-normal text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-800"
          />
        </label>
        <label className="space-y-1.5 text-xs font-semibold text-neutral-700">
          To
          <input
            name="to"
            type="date"
            defaultValue={to}
            min={from || undefined}
            className="h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm font-normal text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-800"
          />
        </label>
        <label className="space-y-1.5 text-xs font-semibold text-neutral-700">
          Email campaign
          <select
            name="campaign"
            defaultValue={campaignId}
            className="h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm font-normal text-foreground"
          >
            <option value="">All campaigns</option>
            {data?.campaignOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-semibold text-neutral-700">
          Form
          <select
            name="form"
            defaultValue={formId}
            className="h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm font-normal text-foreground"
          >
            <option value="">All forms</option>
            {data?.formOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button
            type="submit"
            className="h-10 flex-1 rounded-xl bg-brand px-5 text-xs font-semibold text-white transition-colors hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Apply
          </button>
          <Link
            href="/dashboard/reach/statistics?from=&to="
            className="inline-flex h-10 items-center rounded-xl border border-[#DCE3F5] px-3 text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]"
          >
            All time
          </Link>
        </div>
      </form>
      {invalidRange ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"
        >
          The start date must be on or before the end date.
        </div>
      ) : (
        data && (
          <>
            <section className="space-y-4" aria-labelledby="email-stats-title">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2
                    id="email-stats-title"
                    className="text-xl font-bold tracking-tight text-foreground"
                  >
                    Email campaigns
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Campaigns started in the selected dates · current lifetime
                    results · {organization.timezone}
                  </p>
                </div>
                <a
                  href={exportHref("campaigns")}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]"
                >
                  <Download className="size-4" />
                  Download CSV
                </a>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {metric(
                  "Audience",
                  data.totals.recipients,
                  "Recipients frozen at launch",
                  Users,
                )}
                {metric(
                  "Sent",
                  data.totals.sent,
                  "Accepted by the mail server",
                  Send,
                )}
                {metric(
                  "Delivered",
                  data.totals.delivered,
                  "Confirmed delivery events",
                  MailCheck,
                )}
                {metric(
                  "Bounced",
                  data.totals.bounced,
                  "Rejected after sending",
                  TriangleAlert,
                )}
                {metric(
                  "Failed",
                  data.totals.failed,
                  "Could not be sent",
                  TriangleAlert,
                )}
                {metric(
                  "Unique opens",
                  data.totals.opens,
                  `${percent(rate(data.totals.opens, data.totals.sent))} of sent · approximate`,
                  Mail,
                )}
                {metric(
                  "Unique clicks",
                  data.totals.clicks,
                  `${percent(rate(data.totals.clicks, data.totals.sent))} of sent`,
                  MousePointerClick,
                )}
                {metric(
                  "Unsubscribed",
                  data.totals.unsubscribed,
                  `${percent(rate(data.totals.unsubscribed, data.totals.sent))} of sent`,
                  UserMinus,
                )}
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[950px] text-left text-xs">
                    <thead className="bg-[#F3F6FF] text-neutral-600">
                      <tr>
                        {[
                          "Campaign",
                          "Started",
                          "Audience",
                          "Sent",
                          "Delivered",
                          "Opens",
                          "Clicks",
                          "Bounced",
                          "Failed",
                          "Unsubscribed",
                        ].map((label) => (
                          <th
                            key={label}
                            scope="col"
                            className="px-4 py-3 font-semibold"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9EEFC]">
                      {data.campaigns.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F8FAFF]">
                          <th
                            scope="row"
                            className="max-w-[220px] px-4 py-3 font-semibold text-foreground"
                          >
                            <Link
                              className="hover:underline"
                              href={`/dashboard/campaigns/${row.id}`}
                            >
                              {row.name}
                            </Link>
                            <span className="mt-0.5 block text-[10px] font-normal capitalize text-neutral-500">
                              {row.status.toLowerCase()}
                            </span>
                          </th>
                          <td className="whitespace-nowrap px-4 py-3 text-neutral-600">
                            {formatInZone(row.startedAt, organization.timezone)}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.recipients}
                          </td>
                          <td className="px-4 py-3 tabular-nums">{row.sent}</td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.delivered}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.opens}
                            <span className="block text-[10px] text-neutral-500">
                              {percent(rate(row.opens, row.sent))}
                            </span>
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.clicks}
                            <span className="block text-[10px] text-neutral-500">
                              {percent(rate(row.clicks, row.sent))}
                            </span>
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.bounced}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.failed}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.unsubscribed}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!data.campaigns.length && (
                  <p className="px-5 py-10 text-center text-sm text-neutral-500">
                    No email campaigns started in this date range.
                  </p>
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-neutral-500">
                Opens and clicks are unique recipients. Email clients may block
                or prefetch tracking, so opens are approximate. Sent means
                accepted by the mail server, not confirmed inbox delivery.
              </p>
            </section>
            <section className="space-y-4" aria-labelledby="form-stats-title">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2
                    id="form-stats-title"
                    className="text-xl font-bold tracking-tight text-foreground"
                  >
                    Forms
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Submissions made in the selected dates ·{" "}
                    {organization.timezone}
                  </p>
                </div>
                <a
                  href={exportHref("forms")}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-[#ECF1FF]"
                >
                  <Download className="size-4" />
                  Download CSV
                </a>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {metric(
                  "Submissions",
                  data.formTotals.submissions,
                  "Accepted form submissions",
                  FileText,
                )}
                {metric(
                  "Confirmed sign-ups",
                  data.formTotals.confirmedSignups,
                  "Verified email subscriptions",
                  Mail,
                )}
                {metric(
                  "Unsubscribed",
                  data.formTotals.confirmedUnsubscribes,
                  "Confirmed unsubscribe requests",
                  UserMinus,
                )}
                {metric(
                  "Linked leads",
                  data.formTotals.linkedLeads,
                  "Enquiries connected to CRM leads",
                  FileText,
                )}
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs">
                    <thead className="bg-[#F3F6FF] text-neutral-600">
                      <tr>
                        {[
                          "Form",
                          "Type",
                          "Source",
                          "Status",
                          "Submissions",
                          "Confirmed",
                          "Pending",
                          "Linked leads",
                        ].map((label) => (
                          <th
                            key={label}
                            scope="col"
                            className="px-4 py-3 font-semibold"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9EEFC]">
                      {data.forms.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F8FAFF]">
                          <th
                            scope="row"
                            className="px-4 py-3 font-semibold text-foreground"
                          >
                            <Link
                              className="hover:underline"
                              href={`/dashboard/forms/${row.id}`}
                            >
                              {row.name}
                            </Link>
                          </th>
                          <td className="px-4 py-3 text-neutral-600">
                            {{
                              LEAD_CAPTURE: "Lead capture",
                              SIGNUP: "Email sign-up",
                              UNSUBSCRIBE: "Unsubscribe",
                            }[row.kind] ?? row.kind}
                          </td>
                          <td className="px-4 py-3 text-neutral-600">
                            {row.sourceName}
                          </td>
                          <td className="px-4 py-3 capitalize text-neutral-600">
                            {row.status.toLowerCase()}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.submissions}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.confirmed}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.pending}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.linkedLeads}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!data.forms.length && (
                  <p className="px-5 py-10 text-center text-sm text-neutral-500">
                    No forms match this filter.
                  </p>
                )}
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
