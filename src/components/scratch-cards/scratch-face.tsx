import * as React from "react";
import type { ResolvedDesign } from "@/lib/scratch-design";
import { Snowfall } from "@/components/scratch-cards/snowfall";

/**
 * The card as customers see it: background, logo, headline band and frame, drawn from the owner's design. Used by the sign-up page, the
 * reveal page and the owner's live preview, so what the owner designs is what the customer gets.
 */
export function ScratchFace({
  design,
  organizationName,
  headline,
  backgroundUrl,
  logoUrl,
  children,
}: {
  design: ResolvedDesign;
  organizationName: string;
  headline: string;
  backgroundUrl?: string | null;
  logoUrl?: string | null;
  children: React.ReactNode;
}) {
  const { colors, decorations, layout, fontFamilies } = design;
  const background =
    design.background.mode === "PHOTO" && backgroundUrl
      ? `url("${backgroundUrl}") center / cover no-repeat`
      : design.background.mode === "GRADIENT"
        ? `linear-gradient(180deg, ${design.background.from}, ${design.background.to})`
        : design.background.color;
  const banded = layout === "BANNER";
  const onDark = design.background.mode !== "COLOR" || isDark(design.background.color);

  return (
    <div className="relative min-h-full overflow-hidden px-4 py-10" style={{ background, fontFamily: fontFamilies.body, color: colors.ink }}>
      {design.background.mode === "PHOTO" && backgroundUrl && <div aria-hidden="true" className="absolute inset-0 bg-black/35" />}
      {decorations.snow && <Snowfall />}
      <div className="relative mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-center gap-3" style={{ color: onDark ? "#FFFFFF" : colors.ink }}>
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="size-12 rounded-lg bg-white/90 object-contain p-1" />
          )}
          <p className="text-center text-sm font-bold tracking-wide">{organizationName}</p>
        </div>
        <section
          className="relative overflow-hidden rounded-3xl shadow-[0_30px_70px_-30px_rgba(0,0,0,0.6)]"
          style={{ background: colors.card, border: decorations.frame ? `6px double ${colors.accent}` : undefined }}
        >
          {decorations.ribbon && <div aria-hidden="true" className="h-3 w-full" style={{ background: colors.accent }} />}
          {banded ? (
            <div className="px-6 py-6 text-center" style={{ background: colors.band, color: colors.bandText }}>
              <h1 className="text-2xl font-extrabold tracking-tight" style={{ fontFamily: fontFamilies.headline }}>{headline}</h1>
            </div>
          ) : (
            <div className="px-6 pt-7 text-center">
              <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: colors.accent, fontFamily: fontFamilies.headline }}>{headline}</h1>
            </div>
          )}
          <div className="space-y-5 p-6">{children}</div>
        </section>
      </div>
    </div>
  );
}

/** True when a hex colour is dark enough that white text reads better on it. */
export function isDark(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}
