/** How a scratch-card campaign looks. Christmas is green and red with snow; Classic is the company's plain blue. */
export type ScratchTheme = "CLASSIC" | "CHRISTMAS";

export const SCRATCH_THEMES: Record<
  ScratchTheme,
  { pageBackground: string; card: string; accent: string; accentText: string; ink: string; muted: string; band: string; bandText: string; snow: boolean; button: string }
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
  },
  CHRISTMAS: {
    pageBackground: "radial-gradient(ellipse at top, #1F6B45 0%, #0F3D2A 60%, #08241A 100%)",
    card: "#FFF8EC",
    accent: "#B91C1C",
    accentText: "#FFFFFF",
    ink: "#1F2937",
    muted: "#6B5B4B",
    band: "#B91C1C",
    bandText: "#FDE68A",
    snow: true,
    button: "#B91C1C",
  },
};
