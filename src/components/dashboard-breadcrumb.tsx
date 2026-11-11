"use client"

import { usePathname } from "next/navigation"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"

const LABELS: Record<string, string> = {
  dashboard: "Overview",
  leads: "Leads",
  sources: "Sources",
  new: "New",
  "api-keys": "API keys",
  settings: "Settings",
  setup: "Get started",
  "walk-ins": "Walk-in links",
  reach: "Reach",
  statistics: "Statistics",
  campaigns: "Campaigns",
  journeys: "Journeys",
  forms: "Forms",
  pipelines: "Pipelines",
  board: "Board",
  customers: "Customers",
  operations: "Operations",
  reports: "Reports",
  calls: "Calls",
  conversations: "Conversations",
  meetings: "Meetings",
  calendar: "Calendar",
  availability: "Availability",
  planned: "Planned",
  billing: "Billing",
  telecallers: "Telecallers",
  activity: "Activity",
  whatsapp: "WhatsApp",
  templates: "Templates",
  today: "Today",
  plans: "Follow-up plans",
  inactive: "Inactive leads",
  website: "Website",
  email: "Email",
  "team-board": "Team board",
  replies: "Saved replies",
  library: "File library",
}

/** Record ids (cuid / uuid) are never shown to people. */
const looksLikeId = (segment: string) => /^c[a-z0-9]{20,}$/.test(segment) || /^[0-9a-f-]{32,}$/i.test(segment)
const titleCase = (segment: string) => segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " ")

export function DashboardBreadcrumb({ productsLabel = "Products" }: { productsLabel?: string }) {
  const pathname = usePathname()
  const segments = pathname.split("/").filter(Boolean)

  return (
    <Breadcrumb>
      <BreadcrumbList className="text-neutral-500">
        {segments.map((segment, i) => {
          const href = "/" + segments.slice(0, i + 1).join("/")
          const isLast = i === segments.length - 1
          const label = (segment === "products" ? productsLabel : LABELS[segment]) ?? (looksLikeId(segment) ? "Details" : titleCase(segment))
          return (
            <div key={href} className="flex items-center gap-1.5">
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage className="font-medium text-neutral-700">{label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink href={href} className="text-neutral-500 hover:text-neutral-800">{label}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {!isLast && <BreadcrumbSeparator />}
            </div>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
