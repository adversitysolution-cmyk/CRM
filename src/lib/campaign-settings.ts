import { z } from "zod"

const optionalWebUrl = z.union([z.literal(""), z.string().url().refine((value) => /^https?:\/\//i.test(value), "Use an http or https URL")])
export const campaignSettingsSchema = z.object({
  personalizeTo: z.boolean(),
  replyToEmail: z.union([z.literal(""), z.string().email().max(254)]),
  utmTracking: z.boolean(),
  utmCampaign: z.string().trim().max(100),
  expiresAt: z.string().datetime({ offset: true }).or(z.literal("")),
  customUnsubscribeUrl: optionalWebUrl,
  headerText: z.string().max(500),
  footerText: z.string().max(1000),
  viewInBrowser: z.boolean(),
  shareTitle: z.string().trim().max(60),
  shareDescription: z.string().trim().max(150),
  shareImageUrl: optionalWebUrl,
})
export type CampaignSettings = z.infer<typeof campaignSettingsSchema>
export const defaultCampaignSettings: CampaignSettings = {
  personalizeTo: true, replyToEmail: "", utmTracking: false, utmCampaign: "", expiresAt: "",
  customUnsubscribeUrl: "", headerText: "", footerText: "", viewInBrowser: false,
  shareTitle: "", shareDescription: "", shareImageUrl: "",
}

export function localDateTimeInput(value: string | Date) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function parseCampaignSettings(value: unknown): CampaignSettings {
  const result = campaignSettingsSchema.safeParse({ ...defaultCampaignSettings, ...(value && typeof value === "object" ? value : {}) })
  return result.success ? result.data : defaultCampaignSettings
}
