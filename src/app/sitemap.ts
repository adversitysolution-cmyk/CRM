import type { MetadataRoute } from "next"
import { siteUrl } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  const url = siteUrl()
  const now = new Date()
  return [
    { url: `${url}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${url}/request-callback`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${url}/login`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${url}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: `${url}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
  ]
}
