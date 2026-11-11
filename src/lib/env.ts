import { z } from "zod"

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_TEST: z.string().optional(),
  APP_URL: z.string().url(),
  ENCRYPTION_KEY: z.string().min(1, "ENCRYPTION_KEY is required"),
  META_APP_SECRET: z.string().optional().default(""),
  META_VERIFY_TOKEN: z.string().optional().default(""),
  META_GRAPH_VERSION: z.string().default("v23.0"),
  // WhatsApp (Meta Cloud API). All optional: the app runs without them and the WhatsApp screens say what is missing.
  WHATSAPP_APP_ID: z.string().optional().default(""),
  WHATSAPP_APP_SECRET: z.string().optional().default(""),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(""),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(""),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional().default(""),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(""),
  WHATSAPP_GRAPH_VERSION: z.string().default("v23.0"),
  // No Razorpay account exists yet (Sprint 10 stubbed the provider per the
  // business decision — see BillingWebhookEvent's doc comment). Empty until
  // one does; the route below refuses signature verification with it empty
  // rather than silently accepting unsigned requests.
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
})

export type Env = z.infer<typeof envSchema>

function loadEnv(): Env {
  if (process.env.SKIP_ENV_VALIDATION === "true" || process.env.SKIP_ENV_VALIDATION === "1") {
    return {
      DATABASE_URL: process.env.DATABASE_URL || "postgresql://dummy:dummy@localhost:5432/dummy",
      DATABASE_URL_TEST: process.env.DATABASE_URL_TEST,
      APP_URL: process.env.APP_URL || "https://crm.dotspeaks.com",
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || "0000000000000000000000000000000000000000000000000000000000000000",
      META_APP_SECRET: process.env.META_APP_SECRET || "",
      META_VERIFY_TOKEN: process.env.META_VERIFY_TOKEN || "",
      META_GRAPH_VERSION: process.env.META_GRAPH_VERSION || "v23.0",
      WHATSAPP_APP_ID: process.env.WHATSAPP_APP_ID || "",
      WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET || "",
      WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN || "",
      WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      WHATSAPP_BUSINESS_ACCOUNT_ID: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
      WHATSAPP_WEBHOOK_VERIFY_TOKEN: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "",
      WHATSAPP_GRAPH_VERSION: process.env.WHATSAPP_GRAPH_VERSION || "v23.0",
      RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || "",
      NODE_ENV: (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test" ? process.env.NODE_ENV : "development") as Env["NODE_ENV"],
    }
  }

  const parsed = envSchema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n")
    throw new Error(
      `Invalid environment configuration. Check your .env file against .env.example:\n${issues}`
    )
  }
  return parsed.data
}

export const env = loadEnv()
