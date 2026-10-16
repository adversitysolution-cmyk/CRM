import Link from "next/link"
import { Compass } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandMark } from "@/components/brand/brand-mark"

export function NotFoundView({ home = "/", homeLabel = "Back to home", fullPage = false }: { home?: string; homeLabel?: string; fullPage?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-4 px-4 text-center ${fullPage ? "min-h-svh bg-white" : "min-h-[55vh]"}`}>
      {fullPage && <BrandMark size="lg" />}
      <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-700"><Compass className="size-6" /></span>
      <p className="text-sm font-bold text-brand">404</p>
      <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Page not found</h1>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">The page you’re looking for doesn’t exist, or it may have moved.</p>
      <Button asChild className="h-10 rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-700"><Link href={home}>{homeLabel}</Link></Button>
    </div>
  )
}
