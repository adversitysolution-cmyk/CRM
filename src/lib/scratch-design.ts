import { z } from "zod"

/**
 * How a scratch card looks. The owner picks a preset and changes colours, font, layout and decorations, and can add a background photo
 * and a logo. Stored as data and drawn by our own components, so nothing a user uploads or types can change the page's markup.
 */

/** The fixed list of fonts. Each is a Google Font, loaded only on the pages that show a card. */
export const SCRATCH_FONTS = [
  { key: "playfair", label: "Playfair Display", family: "Playfair Display", kind: "Elegant serif", weights: "400;700" },
  { key: "cormorant", label: "Cormorant Garamond", family: "Cormorant Garamond", kind: "Elegant serif", weights: "400;700" },
  { key: "cinzel", label: "Cinzel", family: "Cinzel", kind: "Classic capitals", weights: "400;700" },
  { key: "abril", label: "Abril Fatface", family: "Abril Fatface", kind: "Bold display", weights: "400" },
  { key: "bebas", label: "Bebas Neue", family: "Bebas Neue", kind: "Bold condensed", weights: "400" },
  { key: "oswald", label: "Oswald", family: "Oswald", kind: "Bold condensed", weights: "400;700" },
  { key: "montserrat", label: "Montserrat", family: "Montserrat", kind: "Clean sans", weights: "400;700" },
  { key: "raleway", label: "Raleway", family: "Raleway", kind: "Clean sans", weights: "400;700" },
  { key: "quicksand", label: "Quicksand", family: "Quicksand", kind: "Rounded sans", weights: "400;700" },
  { key: "mountains", label: "Mountains of Christmas", family: "Mountains of Christmas", kind: "Festive", weights: "400;700" },
  { key: "greatvibes", label: "Great Vibes", family: "Great Vibes", kind: "Script", weights: "400" },
  { key: "dancing", label: "Dancing Script", family: "Dancing Script", kind: "Script", weights: "400;700" },
  { key: "sacramento", label: "Sacramento", family: "Sacramento", kind: "Script", weights: "400" },
  { key: "pacifico", label: "Pacifico", family: "Pacifico", kind: "Playful script", weights: "400" },
  { key: "lobster", label: "Lobster", family: "Lobster", kind: "Playful script", weights: "400" },
] as const;

export type FontKey = (typeof SCRATCH_FONTS)[number]["key"];
export const FONT_KEYS = SCRATCH_FONTS.map((font) => font.key) as [FontKey, ...FontKey[]];

/** Every piece of text on a card that can have its own font. */
export const TEXT_ELEMENTS = [
  { key: "headline", label: "Headline" },
  { key: "prize", label: "Prize line" },
  { key: "body", label: "Text and labels" },
  { key: "terms", label: "Terms and conditions" },
  { key: "code", label: "Discount code" },
  { key: "button", label: "Buttons" },
] as const;
export type TextElement = (typeof TEXT_ELEMENTS)[number]["key"];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a colour");

export const scratchDesignSchema = z.object({
  preset: z.enum(["CLASSIC", "CHRISTMAS", "MINIMAL"]).optional(),
  background: z
    .object({
      mode: z.enum(["COLOR", "GRADIENT", "PHOTO"]).optional(),
      color: hex.optional(),
      from: hex.optional(),
      to: hex.optional(),
    })
    .default({}),
  colors: z
    .object({
      card: hex.optional(),
      band: hex.optional(),
      bandText: hex.optional(),
      accent: hex.optional(),
      ink: hex.optional(),
    })
    .default({}),
  /** The card's font. Used for any text element that has no font of its own. */
  font: z.enum(FONT_KEYS).optional(),
  /** A font for each text element. Empty means the card's font. */
  fonts: z
    .object({
      headline: z.enum(FONT_KEYS).optional(),
      prize: z.enum(FONT_KEYS).optional(),
      body: z.enum(FONT_KEYS).optional(),
      terms: z.enum(FONT_KEYS).optional(),
      code: z.enum(FONT_KEYS).optional(),
      button: z.enum(FONT_KEYS).optional(),
    })
    .default({}),
  layout: z.enum(["BANNER", "CENTERED"]).default("BANNER"),
  decorations: z
    .object({ snow: z.boolean().default(false), ribbon: z.boolean().default(false), frame: z.boolean().default(false) })
    .default({ snow: false, ribbon: false, frame: false }),
});
export type ScratchDesignInput = z.input<typeof scratchDesignSchema>;
export type ScratchDesign = z.infer<typeof scratchDesignSchema>;

type Preset = Required<Pick<ScratchDesign, "preset" | "layout">> & {
  background: { mode: "COLOR" | "GRADIENT"; color?: string; from?: string; to?: string };
  colors: { card: string; band: string; bandText: string; accent: string; ink: string };
  font: FontKey;
  decorations: { snow: boolean; ribbon: boolean; frame: boolean };
};

export const PRESETS: Record<"CLASSIC" | "CHRISTMAS" | "MINIMAL", Preset> = {
  CLASSIC: {
    preset: "CLASSIC",
    layout: "BANNER",
    background: { mode: "COLOR", color: "#F5F8FF" },
    colors: { card: "#FFFFFF", band: "#1212C8", bandText: "#FFFFFF", accent: "#1212C8", ink: "#0B1020" },
    font: "montserrat",
    decorations: { snow: false, ribbon: false, frame: false },
  },
  CHRISTMAS: {
    preset: "CHRISTMAS",
    layout: "BANNER",
    background: { mode: "GRADIENT", from: "#13603F", to: "#073323" },
    colors: { card: "#FFFFFF", band: "#0E5A3C", bandText: "#FFFFFF", accent: "#0E5A3C", ink: "#0E3B29" },
    font: "mountains",
    decorations: { snow: false, ribbon: true, frame: true },
  },
  MINIMAL: {
    preset: "MINIMAL",
    layout: "CENTERED",
    background: { mode: "COLOR", color: "#FFFFFF" },
    colors: { card: "#FFFFFF", band: "#111827", bandText: "#FFFFFF", accent: "#111827", ink: "#111827" },
    font: "raleway",
    decorations: { snow: false, ribbon: false, frame: false },
  },
};

export type ResolvedDesign = {
  preset: "CLASSIC" | "CHRISTMAS" | "MINIMAL";
  background: { mode: "COLOR" | "GRADIENT" | "PHOTO"; color: string; from: string; to: string };
  colors: { card: string; band: string; bandText: string; accent: string; ink: string; muted: string };
  font: FontKey;
  fontFamily: string;
  layout: "BANNER" | "CENTERED";
  decorations: { snow: boolean; ribbon: boolean; frame: boolean };
  hasPhoto: boolean;
  hasLogo: boolean;
  /** The CSS font-family to use for each text element. */
  fontFamilies: Record<TextElement, string>;
  /** Every font the card uses, for loading. */
  fontKeys: FontKey[];
};

/** Parses a saved design. Anything that does not match the rules is dropped, so a bad saved value falls back to the preset. */
export function parseScratchDesign(raw: unknown): ScratchDesign {
  const parsed = scratchDesignSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : scratchDesignSchema.parse({});
}

/**
 * The full look of a card: the preset's defaults, with the owner's changes on top. Photo and logo are only used when the file exists.
 */
export function resolveScratchDesign(input: { theme: "CLASSIC" | "CHRISTMAS" | "MINIMAL" | string; design: unknown; hasPhoto: boolean; hasLogo: boolean }): ResolvedDesign {
  const saved = parseScratchDesign(input.design);
  // With no preset saved, the campaign's own theme decides the starting look.
  const presetKey = (saved.preset ?? (input.theme === "CHRISTMAS" || input.theme === "MINIMAL" ? input.theme : "CLASSIC")) as keyof typeof PRESETS;
  const preset = PRESETS[presetKey];
  const colors = { ...preset.colors, ...stripUndefined(saved.colors) };
  const background = { ...preset.background, ...stripUndefined(saved.background) };
  const chosen = saved.background.mode ?? preset.background.mode;
  const mode = chosen === "PHOTO" && input.hasPhoto ? "PHOTO" : chosen === "GRADIENT" ? "GRADIENT" : "COLOR";
  const fontOf = (key: FontKey) => SCRATCH_FONTS.find((item) => item.key === key) ?? SCRATCH_FONTS[0];
  const card = fontOf(saved.font ?? preset.font);
  const elementFont = (element: TextElement) => fontOf(saved.fonts[element] ?? saved.font ?? preset.font);
  const fontFamilies = Object.fromEntries(TEXT_ELEMENTS.map(({ key }) => [key, `'${elementFont(key).family}', system-ui, sans-serif`])) as Record<TextElement, string>;
  const fontKeys = [...new Set([card.key, ...TEXT_ELEMENTS.map(({ key }) => elementFont(key).key)])] as FontKey[];
  return {
    preset: presetKey,
    background: {
      mode,
      color: background.color ?? "#FFFFFF",
      from: background.from ?? "#13603F",
      to: background.to ?? "#073323",
    },
    colors: { ...colors, muted: mixWithInk(colors.ink) },
    font: card.key,
    fontFamily: fontFamilies.body,
    fontFamilies,
    fontKeys,
    layout: saved.layout ?? preset.layout,
    decorations: { ...preset.decorations, ...saved.decorations },
    hasPhoto: input.hasPhoto,
    hasLogo: input.hasLogo,
  };
}

function stripUndefined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as Partial<T>;
}

/** A softer text colour for captions, a little lighter than the main ink. */
function mixWithInk(ink: string): string {
  const n = parseInt(ink.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * 0.7 + 255 * 0.3);
  const g = Math.round(((n >> 8) & 255) * 0.7 + 255 * 0.3);
  const b = Math.round((n & 255) * 0.7 + 255 * 0.3);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** The one stylesheet link that loads the chosen font. Only the chosen family is fetched. */
export function googleFontHref(key: FontKey): string {
  const font = SCRATCH_FONTS.find((item) => item.key === key) ?? SCRATCH_FONTS[0];
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font.family).replace(/%20/g, "+")}:wght@${font.weights}&display=swap`;
}

/** One stylesheet link that loads the fonts a card uses. */
export function googleFontsHrefFor(keys: FontKey[]): string {
  const families = keys.map((key) => {
    const font = SCRATCH_FONTS.find((item) => item.key === key) ?? SCRATCH_FONTS[0];
    return `family=${encodeURIComponent(font.family).replace(/%20/g, "+")}:wght@${font.weights}`;
  });
  return `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
}

/** One stylesheet link that loads every font, for the owner's designer where each font is shown. */
export function allFontsHref(): string {
  const families = SCRATCH_FONTS.map((font) => `family=${encodeURIComponent(font.family).replace(/%20/g, "+")}`).join("&");
  return `https://fonts.googleapis.com/css2?${families}&display=swap`;
}
