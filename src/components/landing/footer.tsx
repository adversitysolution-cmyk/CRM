import Link from "next/link"

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#06061F] py-14 text-[#B8C3F0]">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 md:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <Link href="/" className="flex items-center gap-2.5" aria-label="LeadHub home">
            <span aria-hidden className="size-7 rounded-full bg-brand-dot" />
            <span className="text-xl font-extrabold tracking-tight text-white">LeadHub</span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed">The all-in-one CRM for teams that grow. Every lead, one place.</p>
        </div>
        <nav aria-label="Product">
          <p className="text-xs font-bold uppercase tracking-wider text-white">Product</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><a href="#journey" className="transition-colors hover:text-white">How it works</a></li>
            <li><a href="#pipelines" className="transition-colors hover:text-white">Pipelines</a></li>
            <li><a href="#automation" className="transition-colors hover:text-white">Automation</a></li>
            <li><a href="#plans" className="transition-colors hover:text-white">Plans</a></li>
            <li><a href="#faq" className="transition-colors hover:text-white">FAQ</a></li>
          </ul>
        </nav>
        <nav aria-label="Company">
          <p className="text-xs font-bold uppercase tracking-wider text-white">Get started</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/request-callback" className="transition-colors hover:text-white">Request a callback</Link></li>
            <li><Link href="/login" className="transition-colors hover:text-white">Sign in</Link></li>
            <li><Link href="/privacy" className="transition-colors hover:text-white">Privacy policy</Link></li>
            <li><Link href="/terms" className="transition-colors hover:text-white">Terms</Link></li>
          </ul>
        </nav>
      </div>
      <p className="mx-auto mt-12 max-w-7xl border-t border-white/10 px-5 pt-6 text-xs sm:px-8">© {new Date().getFullYear()} LeadHub. All rights reserved.</p>
    </footer>
  )
}
