import { CheckCircle2, Clock3, SearchX } from "lucide-react"

export type FinderResult = { outcome: "IN_STOCK" | "OUT_OF_STOCK" | "NOT_IN_CATALOGUE"; matches: { title: string; price: string | null; imageUrl: string | null; url: string | null }[]; /** True only when the details really were emailed. */ emailed?: boolean }

/** The answer shown after someone asks for a product: we have it (with a link), we do not have it right now, or we do not stock it. */
export function FinderResultPanel({ result }: { result: FinderResult }) {
  return (
    <div className="space-y-4 rounded-3xl border border-[#DCE3F5] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(18,18,200,0.5)]">
      {result.outcome === "IN_STOCK" ? (
        <>
          <p className="flex items-center gap-2 text-xl font-extrabold text-emerald-700"><CheckCircle2 className="size-6" /> Good news, we have it</p>
          <p className="text-sm text-[#4B5575]">Here {result.matches.length === 1 ? "is the one that matches" : "are the ones that match"}.{result.emailed ? " We have also emailed you the details." : ""}</p>
          <ul className="space-y-3">
            {result.matches.map((item) => (
              <li key={item.title} className="flex gap-3 rounded-2xl border border-[#DCE3F5] p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {item.imageUrl && <img src={item.imageUrl} alt="" className="size-20 shrink-0 rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[#0B1020]">{item.title}</p>
                  {item.price && <p className="font-bold text-[#1212C8]">{item.price}</p>}
                  {item.url ? <a href={item.url} rel="noopener noreferrer" className="mt-2 inline-block rounded-lg bg-[#1212C8] px-4 py-2 text-xs font-bold text-white">View and buy</a> : <p className="mt-1 text-xs text-[#4B5575]">Ask us in store to get it.</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : result.outcome === "OUT_OF_STOCK" ? (
        <>
          <p className="flex items-center gap-2 text-xl font-extrabold text-amber-700"><Clock3 className="size-6" /> We do not have it right now</p>
          <p className="text-sm leading-relaxed text-[#4B5575]">We do stock this, but none is available today. We have noted your request, and we will email you when it arrives. You do not need to do anything else.</p>
        </>
      ) : (
        <>
          <p className="flex items-center gap-2 text-xl font-extrabold text-[#243053]"><SearchX className="size-6" /> We do not have this yet</p>
          <p className="text-sm leading-relaxed text-[#4B5575]">We do not carry exactly this right now. We have noted what you are looking for, and if it becomes available we will email you.</p>
        </>
      )}
      <p className="text-xs text-[#6B7390]">You can close this page.</p>
    </div>
  )
}
