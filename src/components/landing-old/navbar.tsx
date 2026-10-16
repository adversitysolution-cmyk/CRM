"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Layers, Menu, X } from "lucide-react"
import { Button } from "@/components/ui/button"

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#E7E5E0] bg-[#FAF8F5]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-sm transition-transform group-hover:scale-105">
            <Layers className="size-4.5 text-white" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold tracking-tight text-neutral-900">
              LeadHub
            </span>
            <span className="rounded-md border border-[#E2DFD8] bg-[#F2EFE9] px-1.5 py-0.5 text-[11px] font-semibold text-neutral-700">
              CRM
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-8 md:flex">
          <a
            href="#how-it-works"
            className="text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950"
          >
            How it works
          </a>
          <a
            href="#features"
            className="text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950"
          >
            Telecaller &amp; AI
          </a>
          <a
            href="#integrations"
            className="text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950"
          >
            Integrations
          </a>
          <a
            href="#comparison"
            className="text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950"
          >
            Why LeadHub
          </a>
        </nav>

        {/* Right CTA */}
        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/login"
            className="text-sm font-medium text-neutral-700 transition-colors hover:text-neutral-950 px-3 py-1.5"
          >
            Sign in
          </Link>
          <Button
            asChild
            className="rounded-xl bg-neutral-900 px-5 text-sm font-medium text-white shadow-sm transition-all hover:bg-neutral-800 hover:shadow-md"
          >
            <Link href="/request-callback">
              <span>Request a callback</span>
              <ArrowRight className="ml-1.5 size-3.5" />
            </Link>
          </Button>
        </div>

        {/* Mobile menu button */}
        <div className="flex md:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg p-2 text-neutral-600 hover:text-neutral-950 focus:outline-none"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-b border-[#E7E5E0] bg-[#FAF8F5] px-4 py-6 md:hidden">
          <div className="flex flex-col space-y-4">
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="text-base font-medium text-neutral-700 hover:text-neutral-950"
            >
              How it works
            </a>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="text-base font-medium text-neutral-700 hover:text-neutral-950"
            >
              Telecaller &amp; AI
            </a>
            <a
              href="#integrations"
              onClick={() => setMobileMenuOpen(false)}
              className="text-base font-medium text-neutral-700 hover:text-neutral-950"
            >
              Integrations
            </a>
            <a
              href="#comparison"
              onClick={() => setMobileMenuOpen(false)}
              className="text-base font-medium text-neutral-700 hover:text-neutral-950"
            >
              Why LeadHub
            </a>
            <div className="pt-4 border-t border-[#E7E5E0] flex flex-col gap-3">
              <Link
                href="/login"
                className="text-center text-sm font-medium text-neutral-700 py-2"
              >
                Sign in
              </Link>
              <Button asChild className="w-full rounded-xl bg-neutral-900 text-white hover:bg-neutral-800">
                <Link href="/request-callback">Request a callback</Link>
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
