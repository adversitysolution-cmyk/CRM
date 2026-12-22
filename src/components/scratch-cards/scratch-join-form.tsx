"use client";

import * as React from "react";
import { Loader2, Gift } from "lucide-react";
import type { ResolvedDesign } from "@/lib/scratch-design";
import { ScratchFace } from "@/components/scratch-cards/scratch-face";

/** The customer's own sign-up for a scratch card. Gives one card per phone number, then sends them to scratch it. */
export function ScratchJoinForm({
  campaignId,
  organizationName,
  headline,
  prize,
  range,
  terms,
  design,
  backgroundUrl,
  logoUrl,
  open,
}: {
  campaignId: string;
  organizationName: string;
  headline: string;
  prize: string;
  range: string;
  terms: string;
  design: ResolvedDesign;
  backgroundUrl: string | null;
  logoUrl: string | null;
  open: boolean;
}) {
  const colors = design.colors;
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [website, setWebsite] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const field = "w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2";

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
    <ScratchFace design={design} organizationName={organizationName} headline={headline} backgroundUrl={backgroundUrl} logoUrl={logoUrl}>
      <div className="flex items-center justify-center gap-2 text-sm font-semibold" style={{ color: colors.accent, fontFamily: design.fontFamilies.prize }}>
        <Gift className="size-5" /> {prize}
      </div>
      {open ? (
        <>
          <p className="text-center text-sm" style={{ color: colors.ink }}>
            Your card gives you a surprise discount between <strong>{range}</strong>. It is yours alone, tied to your mobile number, and works once.
          </p>
          <form onSubmit={submit} className="space-y-3" noValidate>
            <div className="absolute -left-[10000px]" aria-hidden="true">
              <label htmlFor="website">Website</label>
              <input id="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: colors.muted }}>Your name</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={field} style={{ color: colors.ink }} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: colors.muted }}>Mobile number</span>
              <input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className={field} style={{ color: colors.ink }} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold" style={{ color: colors.muted }}>Email (optional)</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} style={{ color: colors.ink }} />
            </label>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
            <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold shadow-md disabled:opacity-60" style={{ background: colors.accent, color: "#FFFFFF", fontFamily: design.fontFamilies.button }}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : "Get my scratch card"}
            </button>
          </form>
        </>
      ) : (
        <p className="text-center text-sm" style={{ color: colors.ink }}>This offer is not running right now. Please check back later.</p>
      )}
      {terms && (
        <div className="border-t border-black/10 pt-4">
          <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: colors.muted }}>Terms</p>
          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed" style={{ color: colors.muted, fontFamily: design.fontFamilies.terms }}>{terms}</p>
        </div>
      )}
    </ScratchFace>
  );
}
