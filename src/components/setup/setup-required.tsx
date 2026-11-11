import Link from "next/link"
import { Settings2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { SetupRedirect } from "@/lib/setup-rules"

/** Shown in place of a page that cannot work yet: what is missing, and one button to the page that fixes it. */
export function SetupRequired({ redirect, title }: { redirect: SetupRedirect; title?: string }) {
  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-dashed border-[#C7D1EE] bg-[#F8FAFF] px-6 py-12 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#E9EEFC] text-neutral-800"><Settings2 className="size-5" /></span>
      <h2 className="mt-4 text-lg font-bold text-foreground">{title ?? "One thing to set up first"}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">{redirect.message}</p>
      <Button asChild className="mt-5 h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-700"><Link href={redirect.href}>{redirect.action}</Link></Button>
    </div>
  )
}
