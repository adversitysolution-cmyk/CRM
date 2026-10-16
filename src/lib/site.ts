/** One place for the public address and wording used by the landing page, sitemap, robots and structured data. */
export const SITE = {
  name: "LeadHub",
  title: "LeadHub CRM: lead management, pipelines & email campaigns for growing teams",
  description:
    "LeadHub is the all-in-one CRM for teams of any size. Capture leads from ads and forms, route them through pipelines, call and email them, book meetings and automate follow-ups, all in one place.",
  keywords: [
    "CRM for startups",
    "CRM for growing teams",
    "lead management software",
    "telecaller CRM",
    "sales pipeline software",
    "lead capture CRM",
    "email campaign software",
    "CRM with automation",
    "CRM India",
    "lead tracking software",
  ],
} as const

export function siteUrl(): string {
  const raw = process.env.APP_URL?.trim()
  return (raw && /^https?:\/\//.test(raw) ? raw : "http://localhost:3000").replace(/\/$/, "")
}
