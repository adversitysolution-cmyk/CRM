import * as React from "react"
import { Reveal } from "./reveal"

export function SectionHeading({
  eyebrow,
  title,
  body,
  align = "center",
  tone = "light",
}: {
  eyebrow: string
  title: React.ReactNode
  body?: React.ReactNode
  align?: "center" | "left"
  tone?: "light" | "dark"
}) {
  const dark = tone === "dark"
  return (
    <Reveal className={`${align === "center" ? "mx-auto text-center" : ""} max-w-3xl`}>
      <p className={`inline-flex items-center gap-2.5 rounded-full border px-4 py-1.5 text-sm font-extrabold uppercase tracking-[0.14em] sm:text-[15px] ${dark ? "border-white/15 bg-white/[0.06] text-[#B9C6FF]" : "border-[#D5DEF8] bg-white text-brand"}`}>
        <span aria-hidden className="size-2 rounded-full bg-brand-dot" />
        {eyebrow}
      </p>
      <h2 className={`mt-4 text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl ${dark ? "text-white" : "text-[#0B1020]"}`}>{title}</h2>
      {body && <p className={`mt-4 text-base leading-relaxed sm:text-lg ${dark ? "text-[#B8C3F0]" : "text-[#4B5575]"}`}>{body}</p>}
    </Reveal>
  )
}
