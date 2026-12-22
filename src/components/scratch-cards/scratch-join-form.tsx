"use client";

import * as React from "react";
import { Loader2, Gift } from "lucide-react";
import { SCRATCH_THEMES, type ScratchTheme } from "@/components/scratch-cards/scratch-theme";
import { Snowfall } from "@/components/scratch-cards/snowfall";

/** The customer's own sign-up for a scratch card. Gives one card per phone number, then sends them to scratch it. */
export function ScratchJoinForm({
  campaignId,
  organizationName,
  headline,
  prize,
  range,
  terms,
  theme,
  open,
}: {
  campaignId: string;
  organizationName: string;
  headline: string;
  prize: string;
  range: string;
  terms: string;
  theme: ScratchTheme;
  open: boolean;
}) {
  const style = SCRATCH_THEMES[theme];
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [website, setWebsite] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const response = await fetch(`/api/scratch/${campaignId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone, email, website }),
      });
      const result = (await response.json()) as { ok?: boolean; url?: string | null; message?: string };
      if (result.ok && result.url) {
        window.location.href = result.url;
        return;
      }
      setError(result.message ?? "We could not make your card. Please try again.");
    } catch {
      setError("We could not connect. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="relative min-h-screen px-4 py-10" style={{ background: style.pageBackground }}>
      {style.snow && <Snowfall />}
      <div className="relative mx-auto max-w-md space-y-5">
        <p className="text-center text-sm font-bold tracking-wide" style={{ color: style.bandText }}>{organizationName}</p>
        <section className="overflow-hidden rounded-3xl shadow-[0_30px_70px_-30px_rgba(0,0,0,0.6)]" style={{ background: style.card }}>
          <div className="px-6 py-5 text-center" style={{ background: style.band, color: style.bandText }}>
            <Gift className="mx-auto size-8" />
            <h1 className={`mt-2 text-2xl font-extrabold tracking-tight ${style.headingFont}`}>{headline}</h1>
            <p className="mt-1 text-sm opacity-90">{prize}</p>
          </div>
          <div className="space-y-5 p-6">
            {open ? (
              <>
                <p className="text-center text-sm" style={{ color: style.ink }}>
                  Your card gives you a surprise discount between <strong>{range}</strong>. It is yours alone, tied to your mobile number, and works once.
                </p>
                <form onSubmit={submit} className="space-y-3" noValidate>
                  <div className="absolute -left-[10000px]" aria-hidden="true">
                    <label htmlFor="website">Website</label>
                    <input id="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold" style={{ color: style.muted }}>Your name</span>
                    <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2" style={{ color: style.ink }} />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold" style={{ color: style.muted }}>Mobile number</span>
                    <input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2" style={{ color: style.ink }} />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold" style={{ color: style.muted }}>Email (optional)</span>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2" style={{ color: style.ink }} />
                  </label>
                  {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
                  <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-md disabled:opacity-60" style={{ background: style.button, color: style.accentText }}>
                    {pending ? <Loader2 className="size-4 animate-spin" /> : "Get my scratch card"}
                  </button>
                </form>
              </>
            ) : (
              <p className="text-center text-sm" style={{ color: style.ink }}>This offer is not running right now. Please check back later.</p>
            )}
            {terms && (
              <div className="border-t border-black/10 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: style.muted }}>Terms</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed" style={{ color: style.muted }}>{terms}</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
