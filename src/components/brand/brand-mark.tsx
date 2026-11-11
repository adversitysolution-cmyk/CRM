import { BRAND } from "@/lib/brand"

/** The red dot + product name. Used by every shell so the identity stays consistent. */
export function BrandMark({ size = "md", showName = true, className = "" }: { size?: "sm" | "md" | "lg"; showName?: boolean; className?: string }) {
  const dot = size === "lg" ? "size-9" : size === "sm" ? "size-5" : "size-7"
  const text = size === "lg" ? "text-3xl" : size === "sm" ? "text-base" : "text-xl"
  return <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <span aria-hidden className={`${dot} shrink-0 rounded-full bg-brand-dot shadow-[0_2px_8px_-2px_rgba(225,29,29,0.55)]`} />
    {showName && <span className={`${text} font-extrabold tracking-tight text-brand`}>{BRAND.name}</span>}
  </span>
}
