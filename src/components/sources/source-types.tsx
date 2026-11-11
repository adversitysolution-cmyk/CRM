import { Globe, FileSpreadsheet, ClipboardList, Megaphone, MessageCircle, Share2 } from "lucide-react"
import type { SourceType } from "@prisma/client"

export const SOURCE_TYPE_META: Record<
  SourceType,
  { label: string; description: string; icon: typeof Globe }
> = {
  MANUAL: {
    label: "Added manually",
    description: "A customer added by hand from the Leads page.",
    icon: ClipboardList,
  },
  IMPORT: {
    label: "Imported from a file",
    description: "Customers brought in from an Excel or CSV file.",
    icon: FileSpreadsheet,
  },
  WEBHOOK: {
    label: "Website or any app",
    description: "Point any HTTP POST — a website form, a custom app — at your webhook URL.",
    icon: Globe,
  },
  FORM: {
    label: "LeadHub form",
    description: "A form created in Reach sends submissions directly to LeadHub.",
    icon: ClipboardList,
  },
  MEETING: {
    label: "Meeting booking",
    description: "A visitor booked a meeting through a LeadHub booking page.",
    icon: ClipboardList,
  },
  GOOGLE_FORMS: {
    label: "Google Forms",
    description: "A small Apps Script sends every response to LeadHub.",
    icon: FileSpreadsheet,
  },
  MICROSOFT_FORMS: {
    label: "Microsoft Forms",
    description: "Power Automate forwards new responses through an HTTP action.",
    icon: ClipboardList,
  },
  GOOGLE_ADS: {
    label: "Google Ads lead form",
    description: "Connect a Google Ads lead form extension via webhook integration.",
    icon: Megaphone,
  },
  META_LEAD_ADS: {
    label: "Meta Lead Ads",
    description: "Facebook and Instagram lead ads, connected with a Page access token.",
    icon: Share2,
  },
  WHATSAPP: {
    label: "WhatsApp",
    description: "People who messaged your WhatsApp number first.",
    icon: MessageCircle,
  },
  API: {
    label: "API",
    description: "Leads pushed directly through the public API.",
    icon: Globe,
  },
}

export const SELECTABLE_SOURCE_TYPES = [
  "WEBHOOK",
  "GOOGLE_FORMS",
  "MICROSOFT_FORMS",
  "GOOGLE_ADS",
  "META_LEAD_ADS",
] as const
