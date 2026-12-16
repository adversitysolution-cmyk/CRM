"use client";

import { FinderResultPanel, type FinderResult } from "@/components/qr/finder-result";
import * as React from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { TurnstileWidget } from "@/components/forms/turnstile-widget";
import { validateLeadFormAnswers } from "@/lib/lead-form-submission";
import { visibleFieldKeys, type LeadFormDefinition, type LeadFormKind } from "@/lib/lead-form-definition";
import {
  FormHeaderCard,
  QuestionCard,
  QuestionLabel,
  answerClass,
  buttonTextColor,
  formVars,
  radiusClass,
} from "@/components/forms/form-design";

export function PublicLeadForm({
  formId,
  qrCode,
  staffRef,
  askStaffId,
  kind,
  organizationName,
  definition,
  logoUrl,
  heroUrl,
  inlineUrl,
  turnstileSiteKey,
}: {
  formId: string;
  /** Set when the visitor arrived by scanning this form's QR code. */
  qrCode?: string;
  /** The code in a salesperson's personal link. The lead goes to that person. */
  staffRef?: string;
  /** Show an optional Staff ID box, for a salesperson who tells the customer to fill the form. */
  askStaffId?: boolean;
  kind: LeadFormKind;
  organizationName: string;
  definition: LeadFormDefinition;
  logoUrl?: string;
  heroUrl?: string;
  inlineUrl?: string;
  turnstileSiteKey?: string;
}) {
  const [answers, setAnswers] = React.useState<
    Record<string, string | boolean>
  >({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const [complete, setComplete] = React.useState(false);
  const [interested, setInterested] = React.useState<FinderResult | null>(null);
  const [scratchUrl, setScratchUrl] = React.useState<string | null>(null);
  const [website, setWebsite] = React.useState("");
  const [typedStaffId, setTypedStaffId] = React.useState("");
  const [turnstileToken, setTurnstileToken] = React.useState("");
  const [turnstileReset, setTurnstileReset] = React.useState(0);
  // Follow-up questions appear only when their condition is met; answers to hidden ones are never sent.
  const visible = React.useMemo(() => visibleFieldKeys(definition.fields, answers), [definition.fields, answers]);
  const sendable = React.useMemo(
    () => Object.fromEntries(Object.entries(answers).filter(([key]) => key === "privacyAccepted" || visible.has(key))),
    [answers, visible],
  );
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const validated = validateLeadFormAnswers(definition, sendable);
    if (!validated.ok) {
      setErrors({ [validated.field || "form"]: validated.message });
      return;
    }
    if (definition.spamProtection === "TURNSTILE" && !turnstileToken) {
      setErrors({
        captcha: "Complete the spam verification before submitting.",
      });
      return;
    }
    setPending(true);
    setErrors({});
    try {
      const response = await fetch(`/api/forms/${formId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: sendable, website, turnstileToken, qr: qrCode, ref: staffRef ?? (typedStaffId.trim() || undefined) }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        field?: string;
        message?: string;
        interested?: FinderResult;
        scratchCard?: { url: string } | null;
      };
      if (result.ok) {
        setInterested(result.interested ?? null);
        setScratchUrl(result.scratchCard?.url ?? null);
        setComplete(true);
        return;
      }
      setErrors({
        [result.field || "form"]:
          result.message || "We couldn’t submit your form. Please try again.",
      });
      if (definition.spamProtection === "TURNSTILE") {
        setTurnstileToken("");
        setTurnstileReset((value) => value + 1);
      }
    } catch {
      setErrors({ form: "We couldn’t connect. Please try again." });
      if (definition.spamProtection === "TURNSTILE") {
        setTurnstileToken("");
        setTurnstileReset((value) => value + 1);
      }
    } finally {
      setPending(false);
    }
  }

  const setAnswer = (key: string, value: string | boolean) =>
    setAnswers((current) => ({ ...current, [key]: value }));
  const clearForm = () => {
    setAnswers({});
    setErrors({});
    setWebsite("");
  };
  const showAccent = { accentColor: definition.theme.accent } as React.CSSProperties;
  const header = (
    <FormHeaderCard
      definition={definition}
      organizationName={organizationName}
      logoUrl={logoUrl}
      heroUrl={heroUrl}
      inlineUrl={inlineUrl}
      showRequiredNote={!complete && definition.fields.some((field) => field.required && !field.showWhen)}
    />
  );

  return (
    <main
      className="min-h-screen px-3 py-6 sm:px-6 sm:py-10"
      style={formVars(definition)}
    >
      <div className="mx-auto max-w-[640px] space-y-3">
        {complete && interested ? (
          <>
            {header}
            <FinderResultPanel result={interested} />
          </>
        ) : complete ? (
          <>
            {header}
            <QuestionCard definition={definition}>
              <div role="status" className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-6 shrink-0" style={{ color: definition.theme.accent }} />
                <div>
                  <h2 className="text-lg font-medium">
                    {kind === "LEAD_CAPTURE" ? "Your response has been recorded" : "Check your inbox"}
                  </h2>
                  <p className="mt-2 max-w-prose text-sm leading-6 opacity-80">{definition.successMessage}</p>
                  {scratchUrl && (
                    <a
                      href={scratchUrl}
                      className="mt-4 inline-flex items-center rounded-xl px-4 py-2 text-sm font-semibold text-white"
                      style={{ backgroundColor: definition.theme.accent }}
                    >
                      Scratch to reveal your reward
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      clearForm();
                      setComplete(false);
                    }}
                    className="mt-4 text-sm font-medium underline underline-offset-4"
                    style={{ color: definition.theme.accent }}
                  >
                    Submit another response
                  </button>
                </div>
              </div>
            </QuestionCard>
          </>
        ) : (
          <>
            {header}
            <form
              onSubmit={(event) => {
                void submit(event);
              }}
              className="space-y-3"
              noValidate
            >
              <div className="absolute -left-[10000px]" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </div>
              {definition.fields.filter((field) => visible.has(field.key)).map((field) => {
                const id = `form-field-${field.id}`;
                const error = errors[field.key];
                return (
                  <div key={field.id} className={field.showWhen ? "animate-in fade-in slide-in-from-top-2 duration-300" : undefined}>
                  <QuestionCard definition={definition} invalid={!!error}>
                    {field.type === "CHECKBOX" ? (
                      <label className="flex items-start gap-3 text-base">
                        <input
                          id={id}
                          type="checkbox"
                          checked={answers[field.key] === true}
                          onChange={(event) => setAnswer(field.key, event.target.checked)}
                          required={field.required}
                          aria-invalid={!!error}
                          className="mt-1 size-5 shrink-0"
                          style={showAccent}
                        />
                        <span>
                          {field.label}
                          {field.required && <span className="ml-1 text-red-600" aria-hidden="true">*</span>}
                        </span>
                      </label>
                    ) : (
                      <>
                        <QuestionLabel htmlFor={id} required={field.required}>{field.label}</QuestionLabel>
                        <div className="mt-3">
                          {field.type === "TEXTAREA" ? (
                            <textarea
                              id={id}
                              rows={3}
                              value={String(answers[field.key] ?? "")}
                              onChange={(event) => setAnswer(field.key, event.target.value)}
                              placeholder={field.placeholder || "Your answer"}
                              required={field.required}
                              maxLength={2000}
                              aria-invalid={!!error}
                              className={`${answerClass} min-h-20 resize-y`}
                            />
                          ) : field.type === "SELECT" ? (
                            <select
                              id={id}
                              value={String(answers[field.key] ?? "")}
                              onChange={(event) => setAnswer(field.key, event.target.value)}
                              required={field.required}
                              aria-invalid={!!error}
                              className={`${answerClass} cursor-pointer`}
                            >
                              <option value="">{field.placeholder || "Choose"}</option>
                              {field.options.map((option) => (
                                <option key={option} value={option}>{option}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id={id}
                              type={field.type === "EMAIL" ? "email" : field.type === "PHONE" ? "tel" : "text"}
                              autoComplete={field.key === "email" ? "email" : field.key === "name" ? "name" : field.key === "phone" ? "tel" : "off"}
                              inputMode={field.type === "EMAIL" ? "email" : field.type === "PHONE" ? "tel" : undefined}
                              value={String(answers[field.key] ?? "")}
                              onChange={(event) => setAnswer(field.key, event.target.value)}
                              placeholder={field.placeholder || "Your answer"}
                              required={field.required}
                              maxLength={250}
                              aria-invalid={!!error}
                              className={answerClass}
                            />
                          )}
                        </div>
                      </>
                    )}
                    {error && (
                      <p role="alert" className="mt-2 text-sm font-medium text-red-700">{error}</p>
                    )}
                  </QuestionCard>
                  </div>
                );
              })}
              {definition.privacy.enabled && (
                <QuestionCard definition={definition} invalid={!!errors.privacyAccepted}>
                  <label className="flex items-start gap-3 text-sm leading-6">
                    <input
                      type="checkbox"
                      checked={answers.privacyAccepted === true}
                      onChange={(event) => setAnswer("privacyAccepted", event.target.checked)}
                      aria-invalid={!!errors.privacyAccepted}
                      aria-describedby={errors.privacyAccepted ? "privacy-error" : undefined}
                      className="mt-1 size-5 shrink-0"
                      style={showAccent}
                    />
                    <span>
                      {definition.privacy.label}{" "}
                      <a
                        href={definition.privacy.policyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium underline underline-offset-2"
                      >
                        privacy notice
                      </a>
                      <span className="ml-1 text-red-600" aria-hidden="true">*</span>
                    </span>
                  </label>
                  {errors.privacyAccepted && (
                    <p id="privacy-error" role="alert" className="mt-2 text-sm font-medium text-red-700">
                      {errors.privacyAccepted}
                    </p>
                  )}
                </QuestionCard>
              )}
              {definition.spamProtection === "TURNSTILE" && (
                <QuestionCard definition={definition} invalid={!!errors.captcha}>
                  {turnstileSiteKey ? (
                    <TurnstileWidget siteKey={turnstileSiteKey} onToken={setTurnstileToken} resetSignal={turnstileReset} />
                  ) : (
                    <p className="text-sm text-red-700">Verification is temporarily unavailable.</p>
                  )}
                  {errors.captcha && (
                    <p role="alert" className="mt-2 text-sm font-medium text-red-700">{errors.captcha}</p>
                  )}
                </QuestionCard>
              )}
              {askStaffId && !staffRef && (
                <QuestionCard definition={definition} invalid={false}>
                  <QuestionLabel htmlFor="staff-id" required={false}>Staff ID (optional)</QuestionLabel>
                  <div className="mt-3">
                    <input id="staff-id" value={typedStaffId} onChange={(event) => setTypedStaffId(event.target.value)} maxLength={16} autoComplete="off" placeholder="If someone helped you, enter their ID" className={answerClass} />
                  </div>
                </QuestionCard>
              )}
              {errors.form && (
                <p role="alert" className={`border border-red-200 bg-red-50 p-4 text-sm text-red-800 ${radiusClass(definition)}`}>
                  {errors.form}
                </p>
              )}
              <div className={`flex flex-wrap items-center gap-4 pt-1 ${definition.layout.buttonAlign === "CENTER" ? "justify-center" : "justify-between"}`}>
                <button
                  type="submit"
                  disabled={pending || (definition.spamProtection === "TURNSTILE" && !turnstileSiteKey)}
                  className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg px-7 text-sm font-medium shadow-sm transition-[opacity,transform] duration-150 ease-out hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${definition.layout.buttonAlign === "FULL" ? "w-full" : "min-w-28"}`}
                  style={{ backgroundColor: definition.theme.accent, color: buttonTextColor(definition.theme.accent) }}
                >
                  {pending && <Loader2 className="size-4 animate-spin" />}
                  {pending ? "Sending…" : definition.buttonText}
                </button>
                {definition.layout.buttonAlign !== "FULL" && definition.layout.buttonAlign !== "CENTER" && (
                  <button type="button" onClick={clearForm} className="text-sm font-medium opacity-80 hover:underline hover:underline-offset-4" style={{ color: definition.theme.accent }}>
                    Clear form
                  </button>
                )}
              </div>
            </form>
          </>
        )}
        <p className="pt-3 text-center text-xs opacity-60">A form from {organizationName}</p>
      </div>
    </main>
  );
}
