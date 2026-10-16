"use client"

import * as React from "react"
import Link from "next/link"
import { Layers } from "lucide-react"

export function Footer() {
  return (
    <footer className="border-t border-[#E7E5E0] bg-[#FAF8F5] py-12 text-neutral-600">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-3">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex size-7 items-center justify-center rounded-lg bg-neutral-900 text-white">
                <Layers className="size-4 text-white" />
              </div>
              <span className="text-base font-bold text-neutral-900 tracking-tight">LeadHub</span>
            </Link>
            <p className="text-xs sm:text-sm text-neutral-600 max-w-sm leading-relaxed">
              Unified lead ingestion for marketing agencies and growth teams. Aggregate, normalize, export, and automate in real time.
            </p>

            {/* Clean Status badge without pulsing dots */}
            <div className="inline-flex items-center gap-2 rounded-md border border-[#E2DFD8] bg-white px-2.5 py-1 text-xs font-medium text-neutral-700">
              <span className="font-semibold text-emerald-700">Online</span>
              <span className="text-neutral-400">/</span>
              <span>All Systems Operational</span>
            </div>
          </div>

          {/* Product Links */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900">Product</h4>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <a href="#how-it-works" className="hover:text-neutral-950 transition-colors">
                  How it works
                </a>
              </li>
              <li>
                <a href="#integrations" className="hover:text-neutral-950 transition-colors">
                  Integrations
                </a>
              </li>
              <li>
                <a href="#features" className="hover:text-neutral-950 transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="#api" className="hover:text-neutral-950 transition-colors">
                  API & Webhooks
                </a>
              </li>
            </ul>
          </div>

          {/* Legal Links */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900">Legal</h4>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link href="/privacy" className="hover:text-neutral-950 transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-neutral-950 transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-neutral-950 transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/request-callback" className="hover:text-neutral-950 transition-colors">
                  Request a Callback
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#E7E5E0] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500">
          <div>
            © {new Date().getFullYear()} LeadHub CRM. All rights reserved.
          </div>
          <div>
            Built for modern marketing & sales teams
          </div>
        </div>
      </div>
    </footer>
  )
}
