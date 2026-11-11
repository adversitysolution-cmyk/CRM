import type { Metadata } from "next"
import { SITE, siteUrl } from "@/lib/site"
import { Navbar } from "@/components/landing/navbar"
import { SmoothScroll } from "@/components/landing/smooth-scroll"
import { Hero } from "@/components/landing/hero"
import { JourneyStory } from "@/components/landing/journey-story"
import { PipelineTemplates } from "@/components/landing/pipeline-templates"
import { AutomationBuilder } from "@/components/landing/automation-builder"
import { TeamRoles } from "@/components/landing/team-roles"
import { Everything } from "@/components/landing/everything"
import { WhyLeadHub } from "@/components/landing/why-leadhub"
import { Plans } from "@/components/landing/plans"
import { Faq, FAQS } from "@/components/landing/faq"
import { FinalCta } from "@/components/landing/final-cta"
import { Footer } from "@/components/landing/footer"

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
  keywords: [...SITE.keywords],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: SITE.title,
    description: SITE.description,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: SITE.title, description: SITE.description },
}

export default function LandingPage() {
  const url = siteUrl()
  // Structured data helps search engines show the product, and the questions, as rich results.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${url}/#org`, name: SITE.name, url },
      { "@type": "WebSite", "@id": `${url}/#site`, url, name: SITE.name, publisher: { "@id": `${url}/#org` } },
      {
        "@type": "SoftwareApplication",
        name: SITE.name,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: SITE.description,
        url,
        featureList: [
          "Lead capture from Instagram, Facebook, Google Ads and forms",
          "Sales pipelines with ready-made templates",
          "Telecaller call queue with masked contact details",
          "Email campaigns and automated journeys",
          "Meeting booking links with built-in video rooms",
          "AI-written call scripts and message drafts",
          "Team roles and business teams",
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQS.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
      },
    ],
  }

  return (
    <div className="flex min-h-svh flex-col bg-white text-[#0B1020] selection:bg-brand selection:text-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <SmoothScroll />
      <Navbar />
      <main className="flex-1">
        <Hero />
        <JourneyStory />
        <PipelineTemplates />
        <AutomationBuilder />
        <TeamRoles />
        <Everything />
        <WhyLeadHub />
        <Plans />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  )
}
