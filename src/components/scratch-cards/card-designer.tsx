"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { saveScratchDesign, uploadScratchImage } from "@/actions/scratch-design";
import { PRESETS, SCRATCH_FONTS, TEXT_ELEMENTS, resolveScratchDesign, type FontKey, type ScratchDesign, type TextElement } from "@/lib/scratch-design";
import { ScratchFace } from "@/components/scratch-cards/scratch-face";
import { Button } from "@/components/ui/button";

type Props = {
  campaignId: string;
  organizationName: string;
  headline: string;
  prize: string;
  theme: string;
  initialDesign: ScratchDesign;
  backgroundFileId: string | null;
  logoFileId: string | null;
};

const chip = "rounded-xl border px-3 py-2 text-xs font-semibold";
const on = "border-brand bg-[#ECF1FF] text-foreground";
const off = "border-[#C7D1EE] bg-white text-neutral-700 hover:bg-[#F5F8FF]";

/** A font picker. Each choice is shown in its own face. */
function FontSelect({ value, onChange, placeholder }: { value: string; onChange: (font: FontKey | "") => void; placeholder?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as FontKey | "")} className="h-9 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm">
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {SCRATCH_FONTS.map((font) => (
        <option key={font.key} value={font.key} style={{ fontFamily: `'${font.family}', system-ui, sans-serif` }}>
          {font.label} · {font.kind}
        </option>
      ))}
    </select>
  );
}

/** Owner-only designer: a starting look, then colours, font, layout, decorations and two pictures. The preview is the real card. */
export function CardDesigner(props: Props) {
  const router = useRouter();
  const [draft, setDraft] = React.useState<ScratchDesign>(props.initialDesign);
  const [backgroundFileId, setBackgroundFileId] = React.useState<string | null>(props.backgroundFileId);
  const [logoFileId, setLogoFileId] = React.useState<string | null>(props.logoFileId);
  const [backgroundPreview, setBackgroundPreview] = React.useState<string | null>(props.backgroundFileId ? `/api/scratch/assets/${props.campaignId}/background` : null);
  const [logoPreview, setLogoPreview] = React.useState<string | null>(props.logoFileId ? `/api/scratch/assets/${props.campaignId}/logo` : null);
  const [pendingBackground, setPendingBackground] = React.useState<File | null>(null);
  const [pendingLogo, setPendingLogo] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);

  const resolved = resolveScratchDesign({ theme: draft.preset ?? props.theme, design: draft, hasPhoto: !!backgroundPreview, hasLogo: !!logoPreview });
  const set = (patch: Partial<ScratchDesign>) => setDraft((current) => ({ ...current, ...patch }));
  const setColor = (key: keyof ScratchDesign["colors"], value: string) => set({ colors: { ...draft.colors, [key]: value } });

  function applyPreset(name: keyof typeof PRESETS) {
    const preset = PRESETS[name];
    setDraft({
      preset: name,
      layout: preset.layout,
      background: { mode: preset.background.mode, color: preset.background.color, from: preset.background.from, to: preset.background.to },
      colors: { ...preset.colors },
      font: preset.font,
      fonts: {},
      decorations: { ...preset.decorations },
    });
  }

  function pick(kind: "background" | "logo", file: File | null) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    if (kind === "background") {
      setPendingBackground(file);
      setBackgroundPreview(url);
      setBackgroundFileId(null);
      set({ background: { ...draft.background, mode: "PHOTO" } });
    } else {
      setPendingLogo(file);
      setLogoPreview(url);
      setLogoFileId(null);
    }
  }

  function remove(kind: "background" | "logo") {
    if (kind === "background") {
      setPendingBackground(null);
      setBackgroundPreview(null);
      setBackgroundFileId(null);
      if (draft.background.mode === "PHOTO") set({ background: { ...draft.background, mode: "GRADIENT" } });
    } else {
      setPendingLogo(null);
      setLogoPreview(null);
      setLogoFileId(null);
    }
  }

  async function save() {
    setSaving(true);
    try {
      let bgId = backgroundFileId;
      let logoId = logoFileId;
      if (pendingBackground) {
        const form = new FormData();
        form.append("file", pendingBackground);
        form.append("campaignId", props.campaignId);
        const uploaded = await uploadScratchImage(form);
        if (!uploaded.ok || !uploaded.data) throw new Error(uploaded.ok ? "Could not upload the background" : uploaded.message);
        bgId = uploaded.data.fileId;
      }
      if (pendingLogo) {
        const form = new FormData();
        form.append("file", pendingLogo);
        form.append("campaignId", props.campaignId);
        const uploaded = await uploadScratchImage(form);
        if (!uploaded.ok || !uploaded.data) throw new Error(uploaded.ok ? "Could not upload the logo" : uploaded.message);
        logoId = uploaded.data.fileId;
      }
      const saved = await saveScratchDesign({ campaignId: props.campaignId, design: draft, backgroundFileId: bgId, logoFileId: logoId });
      if (!saved.ok) throw new Error(saved.message);
      toast.success("Card design saved");
      setPendingBackground(null);
      setPendingLogo(null);
      setBackgroundFileId(bgId);
      setLogoFileId(logoId);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the design");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,380px)]">
      <div className="space-y-6">
        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Start from a look</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {(["CLASSIC", "CHRISTMAS", "MINIMAL"] as const).map((name) => (
              <button key={name} type="button" onClick={() => applyPreset(name)} className={`${chip} ${draft.preset === name ? on : off}`}>
                {name === "CLASSIC" ? "Classic blue" : name === "CHRISTMAS" ? "Christmas green" : "Minimal"}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Background</h2>
          <div className="flex flex-wrap gap-2">
            {(["COLOR", "GRADIENT", "PHOTO"] as const).map((mode) => (
              <button key={mode} type="button" disabled={mode === "PHOTO" && !backgroundPreview} onClick={() => set({ background: { ...draft.background, mode } })} className={`${chip} ${draft.background.mode === mode ? on : off} disabled:opacity-40`}>
                {mode === "COLOR" ? "Solid colour" : mode === "GRADIENT" ? "Gradient" : "Photo"}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {draft.background.mode === "GRADIENT" ? (
              <>
                <label className="flex items-center gap-2">From <input type="color" value={resolved.background.from} onChange={(e) => set({ background: { ...draft.background, from: e.target.value } })} /></label>
                <label className="flex items-center gap-2">To <input type="color" value={resolved.background.to} onChange={(e) => set({ background: { ...draft.background, to: e.target.value } })} /></label>
              </>
            ) : (
              <label className="flex items-center gap-2">Colour <input type="color" value={resolved.background.color} onChange={(e) => set({ background: { ...draft.background, color: e.target.value } })} /></label>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-700">Background photo (optional)</label>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pick("background", e.target.files?.[0] ?? null)} className="block w-full text-xs" />
              {backgroundPreview && <button type="button" onClick={() => remove("background")} className="text-[11px] font-semibold text-red-700 hover:underline">Remove photo</button>}
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-700">Logo (optional)</label>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pick("logo", e.target.files?.[0] ?? null)} className="block w-full text-xs" />
              {logoPreview && <button type="button" onClick={() => remove("logo")} className="text-[11px] font-semibold text-red-700 hover:underline">Remove logo</button>}
            </div>
          </div>
          <p className="text-[11px] text-neutral-500">PNG, JPEG or WebP, up to 1.5 MB. Photos are darkened a little so the text stays readable.</p>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Colours</h2>
          <div className="flex flex-wrap gap-4 text-xs">
            {([["card", "Card"], ["band", "Headline band"], ["bandText", "Band text"], ["accent", "Accent"], ["ink", "Text"]] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                {label} <input type="color" value={resolved.colors[key]} onChange={(e) => setColor(key, e.target.value)} />
              </label>
            ))}
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Fonts</h2>
          <p className="text-[11px] text-neutral-500">Choose a font for each part of the card. Any part left on &ldquo;Card font&rdquo; uses the card font below.</p>
          <div className="space-y-3">
            <div className="grid items-center gap-2 sm:grid-cols-[160px_1fr]">
              <span className="text-xs font-semibold text-neutral-700">Card font</span>
              <FontSelect value={resolved.font} onChange={(font) => font && set({ font })} />
            </div>
            {TEXT_ELEMENTS.map((element) => (
              <div key={element.key} className="grid items-center gap-2 sm:grid-cols-[160px_1fr]">
                <span className="text-xs font-semibold text-neutral-700">{element.label}</span>
                <div className="flex flex-col gap-1">
                  <FontSelect value={draft.fonts?.[element.key] ?? ""} placeholder="Card font" onChange={(font) => set({ fonts: { ...draft.fonts, [element.key]: (font || undefined) as FontKey | undefined } })} />
                  <span className="truncate px-1 text-base" style={{ fontFamily: resolved.fontFamilies[element.key] }}>
                    {element.key === "terms" ? "Valid once, for the customer named on the card." : element.key === "code" ? "ABCD-1234" : element.key === "headline" ? "Merry Christmas" : element.key === "prize" ? "₹2,500 off" : element.key === "button" ? "Get my scratch card" : "Your name, mobile number and email"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h2 className="text-sm font-bold text-foreground">Layout and decorations</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => set({ layout: "BANNER" })} className={`${chip} ${draft.layout === "BANNER" ? on : off}`}>Headline band</button>
            <button type="button" onClick={() => set({ layout: "CENTERED" })} className={`${chip} ${draft.layout === "CENTERED" ? on : off}`}>Centred, no band</button>
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            {([["ribbon", "Top ribbon"], ["frame", "Double frame"], ["snow", "Falling snow"]] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input type="checkbox" checked={draft.decorations[key]} onChange={(e) => set({ decorations: { ...draft.decorations, [key]: e.target.checked } })} /> {label}
              </label>
            ))}
          </div>
        </section>

        <div className="flex gap-2">
          <Button type="button" onClick={save} disabled={saving} className="h-10 rounded-xl bg-brand px-5 text-xs font-semibold text-white hover:bg-brand-700">
            {saving ? <Loader2 className="size-4 animate-spin" /> : "Save design"}
          </Button>
        </div>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        <p className="mb-2 text-xs font-semibold text-neutral-600">Preview</p>
        <div className="overflow-hidden rounded-3xl border border-[#DCE3F5]">
          <ScratchFace design={resolved} organizationName={props.organizationName} headline={props.headline} backgroundUrl={backgroundPreview} logoUrl={logoPreview}>
            <p className="text-center text-sm font-semibold" style={{ color: resolved.colors.accent }}>{props.prize}</p>
            <div className="rounded-2xl border p-5 text-center" style={{ borderColor: resolved.colors.accent }}>
              <p className="text-xs font-semibold" style={{ color: resolved.colors.muted }}>You won</p>
              <p className="text-2xl font-extrabold" style={{ color: resolved.colors.accent }}>₹2,500 off</p>
              <p className="mt-2 font-mono text-lg font-bold tracking-[0.2em]" style={{ color: resolved.colors.ink }}>ABCD-1234</p>
            </div>
            <p className="text-center text-xs" style={{ color: resolved.colors.muted }}>Sample preview. Customers see their own code.</p>
          </ScratchFace>
        </div>
      </aside>
    </div>
  );
}
