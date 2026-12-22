/** How a scratch-card campaign looks. Christmas is green and red with snow; Classic is the company's plain blue. */
export type ScratchTheme = "CLASSIC" | "CHRISTMAS";

export const SCRATCH_THEMES: Record<
  ScratchTheme,
  { pageBackground: string; card: string; accent: string; accentText: string; ink: string; muted: string; band: string; bandText: string; snow: boolean; button: string; headingFont: string }
> = {
  CLASSIC: {
    pageBackground: "linear-gradient(180deg, #F5F8FF 0%, #E9EFFF 100%)",
    card: "#FFFFFF",
    accent: "#1212C8",
    accentText: "#FFFFFF",
    ink: "#0B1020",
    muted: "#6B7390",
    band: "#1212C8",
    bandText: "#FFFFFF",
    snow: false,
    button: "#1212C8",
    headingFont: "",
  },
  CHRISTMAS: {
    // Deep emerald background, white card with an emerald band, serif headings. Taken from the approved Christmas references.
    pageBackground: "linear-gradient(180deg, #13603F 0%, #0B4A31 55%, #073323 100%)",
    card: "#FFFFFF",
    accent: "#0E5A3C",
    accentText: "#FFFFFF",
    ink: "#0E3B29",
    muted: "#4E6B5C",
    band: "#0E5A3C",
    bandText: "#FFFFFF",
    snow: false,
    button: "#0E5A3C",
    headingFont: "font-serif tracking-wide",
  },
};
