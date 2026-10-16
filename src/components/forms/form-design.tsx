import * as React from "react"
import Image from "next/image"
import type { LeadFormDefinition } from "@/lib/lead-form-definition"

/** Shared look of a published form and of the builder preview: a header card, then one card per question. */

export function buttonTextColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.58 ? "#0B1020" : "#FFFFFF"
}

export function radiusClass(definition: LeadFormDefinition) {
  return definition.theme.radius === "SQUARE" ? "rounded-md" : definition.theme.radius === "SOFT" ? "rounded-xl" : "rounded-2xl"
}

/** CSS variables the cards read, so the accent colour reaches focus states without extra props. */
export function formVars(definition: LeadFormDefinition): React.CSSProperties {
  return { "--form-accent": definition.theme.accent, backgroundColor: definition.theme.background, color: definition.theme.text } as React.CSSProperties
}

/** Underlined answer field, like Google Forms. */
export const answerClass =
  "block w-full border-0 border-b border-black/30 bg-transparent px-0 py-2 text-base outline-none transition-[border-color,box-shadow] placeholder:text-black/40 focus:border-[var(--form-accent)] focus:shadow-[0_1px_0_0_var(--form-accent)] disabled:cursor-not-allowed disabled:opacity-70 aria-[invalid=true]:border-red-600"

export function QuestionCard({ definition, invalid = false, children }: { definition: LeadFormDefinition; invalid?: boolean; children: React.ReactNode }) {
  return (
    <section
      className={`border bg-clip-padding p-5 transition-shadow focus-within:shadow-[inset_4px_0_0_0_var(--form-accent)] sm:p-6 ${radiusClass(definition)} ${invalid ? "border-red-500" : "border-black/10"}`}
      style={{ backgroundColor: definition.theme.surface }}
    >
      {children}
    </section>
  )
}

export function QuestionLabel({ htmlFor, required, children }: { htmlFor?: string; required: boolean; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block text-base font-medium leading-6">
      {children}
      {required && <span className="ml-1 text-red-600" aria-hidden="true">*</span>}
    </label>
  )
}

export function FormHeaderCard({
  definition,
  organizationName,
  logoUrl,
  heroUrl,
  inlineUrl,
  compact = false,
  showRequiredNote,
}: {
  definition: LeadFormDefinition
  organizationName: string
  logoUrl?: string
  heroUrl?: string
  inlineUrl?: string
  compact?: boolean
  showRequiredNote: boolean
}) {
  const align = definition.layout.headingAlign === "CENTER" ? "text-center" : "text-left"
  return (
    <header className={`overflow-hidden border border-black/10 ${radiusClass(definition)}`} style={{ backgroundColor: definition.theme.surface }}>
      {heroUrl && <Image src={heroUrl} alt="" width={1200} height={420} unoptimized className={`w-full object-cover ${compact ? "h-28" : "max-h-56"}`} priority={!compact} />}
      <div className="h-2.5 w-full" style={{ backgroundColor: definition.theme.accent }} />
      <div className={compact ? "space-y-3 p-5" : "space-y-4 p-6 sm:p-8"}>
        {logoUrl && (
          <div className={`flex ${definition.layout.logoAlign === "CENTER" ? "justify-center" : definition.layout.logoAlign === "RIGHT" ? "justify-end" : "justify-start"}`}>
            <Image src={logoUrl} alt={`${organizationName} logo`} width={180} height={72} unoptimized className="h-12 w-auto max-w-44 object-contain" />
          </div>
        )}
        <div className={align}>
          <h1 className={`font-semibold tracking-tight ${compact ? "text-2xl" : "text-3xl"}`}>{definition.title}</h1>
          {definition.description && <p className="mt-3 whitespace-pre-line text-sm leading-6 opacity-80">{definition.description}</p>}
        </div>
        {definition.contentText && <p className="whitespace-pre-line text-sm leading-6 opacity-80">{definition.contentText}</p>}
        {inlineUrl && (
          <figure>
            <Image src={inlineUrl} alt={definition.inlineImageAlt} width={1100} height={650} unoptimized className="max-h-80 w-full rounded-lg object-cover" />
            {definition.inlineImageCaption && <figcaption className="mt-2 text-xs opacity-65">{definition.inlineImageCaption}</figcaption>}
          </figure>
        )}
        {showRequiredNote && (
          <>
            <hr className="border-black/10" />
            <p className="text-sm text-red-600">* Indicates required question</p>
          </>
        )}
      </div>
    </header>
  )
}
