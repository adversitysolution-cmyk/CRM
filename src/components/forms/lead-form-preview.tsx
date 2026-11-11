"use client";

import * as React from "react";
import { visibleFieldKeys, type LeadFormDefinition } from "@/lib/lead-form-definition";
import {
  FormHeaderCard,
  QuestionCard,
  QuestionLabel,
  answerClass,
  buttonTextColor,
  formVars,
} from "@/components/forms/form-design";

/** The draft preview shown in the builder. It uses the same cards as the published form, with the controls switched off. */
export function LeadFormPreview({
  definition,
  logoUrl,
  heroUrl,
  inlineUrl,
  compact = false,
}: {
  definition: LeadFormDefinition;
  logoUrl?: string;
  heroUrl?: string;
  inlineUrl?: string;
  compact?: boolean;
}) {
  const accent = { accentColor: definition.theme.accent } as React.CSSProperties;
  // Questions that other questions depend on can be tried here, so you can see the follow-ups appear and disappear.
  const [tryAnswers, setTryAnswers] = React.useState<Record<string, string | boolean>>({});
  const sources = React.useMemo(() => new Set(definition.fields.flatMap((field) => (field.showWhen ? [field.showWhen.fieldKey] : []))), [definition.fields]);
  const visible = React.useMemo(() => visibleFieldKeys(definition.fields, tryAnswers), [definition.fields, tryAnswers]);
  return (
    <div className={`w-full ${compact ? "p-3" : "p-4 sm:p-6"}`} style={formVars(definition)}>
      <div className="mx-auto max-w-[620px] space-y-3">
        <FormHeaderCard
          definition={definition}
          organizationName="Your company"
          logoUrl={logoUrl}
          heroUrl={heroUrl}
          inlineUrl={inlineUrl}
          compact={compact}
          showRequiredNote={definition.fields.some((field) => field.required)}
        />
        {definition.fields.filter((field) => visible.has(field.key)).map((field) => (
          <div key={field.id} className={field.showWhen ? "animate-in fade-in slide-in-from-top-2 duration-300" : undefined}>
          <QuestionCard definition={definition}>
            {field.type === "CHECKBOX" ? (
              <label className="flex items-start gap-3 text-base">
                <input
                  type="checkbox"
                  disabled={!sources.has(field.key)}
                  checked={tryAnswers[field.key] === true}
                  onChange={(event) => setTryAnswers((current) => ({ ...current, [field.key]: event.target.checked }))}
                  className="mt-1 size-5 shrink-0"
                  style={accent}
                />
                <span>
                  {field.label}
                  {field.required && <span className="ml-1 text-red-600" aria-hidden="true">*</span>}
                </span>
              </label>
            ) : (
              <>
                <QuestionLabel required={field.required}>{field.label}</QuestionLabel>
                <div className="mt-3">
                  {field.type === "TEXTAREA" ? (
                    <textarea disabled rows={2} placeholder={field.placeholder || "Your answer"} className={`${answerClass} resize-none`} />
                  ) : field.type === "SELECT" ? (
                    <select
                      disabled={!sources.has(field.key)}
                      value={String(tryAnswers[field.key] ?? "")}
                      onChange={(event) => setTryAnswers((current) => ({ ...current, [field.key]: event.target.value }))}
                      className={answerClass}
                    >
                      <option value="">{field.placeholder || "Choose"}</option>
                      {field.options.map((choice) => (
                        <option key={choice}>{choice}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      disabled
                      type={field.type === "EMAIL" ? "email" : field.type === "PHONE" ? "tel" : "text"}
                      placeholder={field.placeholder || "Your answer"}
                      className={answerClass}
                    />
                  )}
                </div>
              </>
            )}
          </QuestionCard>
          </div>
        ))}
        {definition.privacy.enabled && (
          <QuestionCard definition={definition}>
            <label className="flex items-start gap-3 text-sm leading-6">
              <input type="checkbox" disabled className="mt-1 size-5 shrink-0" style={accent} />
              <span>
                {definition.privacy.label}{" "}
                {definition.privacy.policyUrl ? (
                  <a href={definition.privacy.policyUrl} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">
                    privacy notice
                  </a>
                ) : (
                  <span className="font-semibold text-amber-700">Add a privacy notice link</span>
                )}
                <span className="ml-1 text-red-600" aria-hidden="true">*</span>
              </span>
            </label>
          </QuestionCard>
        )}
        {definition.spamProtection === "TURNSTILE" && (
          <QuestionCard definition={definition}>
            <p className="text-xs opacity-65">Spam verification appears here on the published form.</p>
          </QuestionCard>
        )}
        <div className={`flex items-center gap-4 pt-1 ${definition.layout.buttonAlign === "CENTER" ? "justify-center" : "justify-between"}`}>
          <button
            type="button"
            disabled
            className={`h-11 cursor-not-allowed rounded-lg px-7 text-sm font-medium opacity-90 shadow-sm ${definition.layout.buttonAlign === "FULL" ? "w-full" : "w-auto"}`}
            style={{ backgroundColor: definition.theme.accent, color: buttonTextColor(definition.theme.accent) }}
          >
            {definition.buttonText}
          </button>
          {definition.layout.buttonAlign === "LEFT" && (
            <span className="text-sm font-medium opacity-80" style={{ color: definition.theme.accent }}>Clear form</span>
          )}
        </div>
      </div>
    </div>
  );
}
