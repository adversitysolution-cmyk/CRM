import Link from "next/link"
import {
  ArrowRight,
  Share2,
  FileSpreadsheet,
  ClipboardList,
  Megaphone,
  Globe,
  Download,
  KeyRound,
  Radio,
  ShieldCheck,
  Zap,
  BarChart3,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"

export default function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <SourcesRow />
        <HowItWorks />
        <FeatureGrid />
        <ApiExample />
        <CtaSection />
      </main>
      <SiteFooter />
    </div>
  )
}

function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <div className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md text-sm font-bold">
            L
          </div>
          LeadHub
        </Link>
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild>
            <Link href="/signup">Get started</Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 text-center md:px-6 md:py-28">
      <Badge variant="secondary" className="mb-4">
        Built for teams tired of scattered spreadsheets
      </Badge>
      <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-balance md:text-6xl">
        Every lead, from everywhere, in one place.
      </h1>
      <p className="text-muted-foreground mx-auto mt-6 max-w-xl text-lg text-balance">
        LeadHub connects Meta, Google Forms, Microsoft Forms, Google Ads and any website form
        to a single inbox — searchable, exportable to Excel, and available through a simple API.
      </p>
      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Button asChild size="lg">
          <Link href="/signup">
            Get started free
            <ArrowRight className="size-4" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/login">Log in</Link>
        </Button>
      </div>
    </section>
  )
}

const SOURCES = [
  { icon: Share2, label: "Meta Lead Ads" },
  { icon: FileSpreadsheet, label: "Google Forms" },
  { icon: ClipboardList, label: "Microsoft Forms" },
  { icon: Megaphone, label: "Google Ads" },
  { icon: Globe, label: "Any website" },
]

function SourcesRow() {
  return (
    <section className="border-y bg-[var(--muted)]/40 py-10">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <p className="text-muted-foreground mb-6 text-center text-sm font-medium tracking-wide uppercase">
          Connects every source that can send an HTTP POST
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
          {SOURCES.map((source) => (
            <div key={source.label} className="text-muted-foreground flex items-center gap-2">
              <source.icon className="size-5" />
              <span className="text-sm font-medium">{source.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

const STEPS = [
  {
    icon: ShieldCheck,
    title: "Create account and company",
    description: "Sign up, tell us your company name and type, and land in your own workspace.",
  },
  {
    icon: Radio,
    title: "Connect your lead sources",
    description: "Copy a unique webhook URL, or paste it into Google Forms, Power Automate or Meta.",
  },
  {
    icon: Download,
    title: "Get leads in Excel or API",
    description: "View, filter and download leads as a dated Excel sheet, or pull them through your key.",
  },
]

function HowItWorks() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 md:px-6">
      <div className="mb-12 text-center">
        <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
        <p className="text-muted-foreground mt-2">Three steps between signup and your first lead.</p>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        {STEPS.map((step, i) => (
          <Card key={step.title} className="relative">
            <CardContent className="pt-6">
              <div className="bg-primary text-primary-foreground mb-4 flex size-10 items-center justify-center rounded-full text-sm font-semibold">
                {i + 1}
              </div>
              <step.icon className="text-muted-foreground mb-3 size-5" />
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-muted-foreground mt-1 text-sm">{step.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}

const FEATURES = [
  {
    icon: Zap,
    title: "Real-time ingestion",
    description:
      "Leads land within seconds of arriving, normalized to name, email, phone and every other field.",
  },
  {
    icon: BarChart3,
    title: "Built-in reporting",
    description: "Daily totals, source breakdowns and a 14-day trend, right on your overview.",
  },
  {
    icon: Download,
    title: "Excel and CSV export",
    description: "Date-range filtered downloads with a Leads sheet, a daily summary and an about tab.",
  },
  {
    icon: KeyRound,
    title: "A real public API",
    description: "Authenticated by API keys, so your existing applications can read and push leads.",
  },
  {
    icon: ShieldCheck,
    title: "Strict tenant isolation",
    description: "Every query is scoped to your organization. Your leads are never visible to anyone else.",
  },
  {
    icon: Radio,
    title: "Five source types",
    description: "Meta, Google Forms, Microsoft Forms, Google Ads and any website — one pipeline for all.",
  },
]

function FeatureGrid() {
  return (
    <section className="bg-[var(--muted)]/40 border-y py-20">
      <div className="mx-auto max-w-6xl px-4 md:px-6">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-semibold tracking-tight">Everything a lead-collection CRM needs</h2>
          <p className="text-muted-foreground mt-2">Nothing it doesn&apos;t.</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Card key={feature.title}>
              <CardContent className="pt-6">
                <feature.icon className="text-primary mb-3 size-5" />
                <h3 className="font-semibold">{feature.title}</h3>
                <p className="text-muted-foreground mt-1 text-sm">{feature.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}

function ApiExample() {
  const example = `curl -H "Authorization: Bearer $LEADHUB_KEY" \\
  "https://crm.example.com/api/v1/leads?from=2026-09-01&to=2026-09-21&format=xlsx" \\
  -o leads.xlsx`

  return (
    <section className="mx-auto max-w-4xl px-4 py-20 md:px-6">
      <div className="mb-8 text-center">
        <h2 className="text-3xl font-semibold tracking-tight">A simple, real API</h2>
        <p className="text-muted-foreground mt-2">
          One key. JSON, Excel or CSV. No CRM to build on your side.
        </p>
      </div>
      <div className="bg-foreground text-background overflow-x-auto rounded-lg p-5">
        <pre className="text-sm">
          <code>{example}</code>
        </pre>
      </div>
    </section>
  )
}

function CtaSection() {
  return (
    <section className="mx-auto max-w-4xl px-4 pb-24 text-center md:px-6">
      <Card className="bg-primary text-primary-foreground border-none">
        <CardContent className="flex flex-col items-center gap-4 py-14">
          <h2 className="text-3xl font-semibold tracking-tight">Ready to stop losing leads?</h2>
          <p className="max-w-md opacity-90">
            Create your workspace and connect your first source in under five minutes.
          </p>
          <Button asChild size="lg" variant="secondary">
            <Link href="/signup">
              Get started free
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}

function SiteFooter() {
  return (
    <footer className="border-t py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 text-sm sm:flex-row sm:justify-between md:px-6">
        <p className="text-muted-foreground">© {new Date().getFullYear()} LeadHub CRM</p>
        <div className="flex items-center gap-4">
          <Link href="/privacy" className="text-muted-foreground hover:text-foreground">
            Privacy
          </Link>
          <Separator orientation="vertical" className="h-4" />
          <Link href="/terms" className="text-muted-foreground hover:text-foreground">
            Terms
          </Link>
        </div>
      </div>
    </footer>
  )
}
