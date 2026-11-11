"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"

const SIZES = [10, 25, 50, 100]

/** "Rows per page". Changing it goes back to the first page so nobody lands past the end. */
export function PageSizeSelect({ size }: { size: number }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  function change(next: number) {
    const params = new URLSearchParams(searchParams.toString())
    params.set("size", String(next))
    params.delete("page")
    router.push(`${pathname}?${params.toString()}`)
  }
  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      Rows per page
      <select value={size} onChange={(event) => change(Number(event.target.value))} className="h-9 rounded-lg border border-[#C7D1EE] bg-white px-2 text-sm text-foreground outline-none focus:border-brand focus:ring-1 focus:ring-brand">
        {SIZES.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  )
}
