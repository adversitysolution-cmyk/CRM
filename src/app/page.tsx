import type { Metadata } from "next"
import { Navbar } from "@/components/landing/navbar"
import { Hero } from "@/components/landing/hero"
import { InteractiveWorkflow } from "@/components/landing/interactive-workflow"
import { SmartPipeline } from "@/components/landing/smart-pipeline"
import { IntegrationsShowcase } from "@/components/landing/integrations-showcase"
import { FeaturesBento } from "@/components/landing/features-bento"
import { ComparisonSection } from "@/components/landing/comparison-section"
import { CodeShowcase } from "@/components/landing/code-showcase"
import { CtaSection } from "@/components/landing/cta-section"
import { Footer } from "@/components/landing/footer"

export const metadata: Metadata = {
  title: "LeadHub CRM — AI-Powered Telecaller CRM & Omnichannel Lead Capture",
  description:
    "Stream real-time leads from Meta (Instagram & Facebook), Google Ads, and forms directly into prioritized telecaller queues with instant Gemini AI call scripts and conversion tracking.",
}

export default function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col bg-[#FAF8F5] text-neutral-900 selection:bg-neutral-900 selection:text-white">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <InteractiveWorkflow />
        <SmartPipeline />
        <IntegrationsShowcase />
        <FeaturesBento />
        <ComparisonSection />
        <CodeShowcase />
        <CtaSection />
      </main>
      <Footer />
    </div>
  )
}
