"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

const TABS = [
  { href: "/dashboard/pipelines", label: "My pipelines" },
  { href: "/dashboard/pipelines/templates", label: "Templates" },
]

/** Switches between the pipelines in use and the templates they can be started from. */
export function PipelineTabs() {
  const pathname = usePathname()
  return (
    <nav aria-label="Pipelines and templates" className="flex gap-1 rounded-xl bg-[#F3F0EA] p-1 sm:w-fit">
      {TABS.map((tab) => {
        const active = tab.href === "/dashboard/pipelines/templates" ? pathname.startsWith(tab.href) : !pathname.startsWith("/dashboard/pipelines/templates")
        return (
          <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} className={`flex-1 rounded-lg px-4 py-2 text-center text-xs font-semibold transition-colors sm:flex-none ${active ? "bg-white text-foreground shadow-xs" : "text-neutral-600 hover:text-foreground"}`}>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
