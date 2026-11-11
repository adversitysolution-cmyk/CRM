"use client";

import * as React from "react";
import { copyText } from "@/lib/copy-text"
import { newId } from "@/lib/client-id"
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Laptop,
  Loader2,
  Send,
  Pause,
  Pencil,
  Smartphone,
  StretchHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { arrayMove } from "@dnd-kit/sortable";
import { QuestionBuilder } from "@/components/forms/question-builder";
import { LeadFormPreview } from "@/components/forms/lead-form-preview";
import { FormRoutingCard, type RoutingProps } from "@/components/forms/form-routing-card";
import { setLeadFormPipeline,
  removeLeadFormAsset,
  saveLeadFormDefinition,
  uploadLeadFormAsset,
  changeLeadFormStatus,
} from "@/actions/lead-forms";
import type {
  LeadFormDefinition,
  LeadFormField,
  LeadFormKind,
} from "@/lib/lead-form-definition";

type Panel = "content" | "fields" | "appearance" | "privacy";
const addable: { type: LeadFormField["type"]; label: string; preset?: "YESNO" }[] = [
  { type: "TEXT", label: "Short text" },
  { type: "PHONE", label: "Phone" },
  { type: "TEXTAREA", label: "Multi-line answer" },
  { type: "SELECT", label: "Dropdown" },
  { type: "SELECT", label: "Yes / No question", preset: "YESNO" },
  { type: "CHECKBOX", label: "Checkbox" },
];

type Align = "LEFT" | "CENTER" | "RIGHT" | "FULL";
const ALIGN_META: Record<Align, { label: string; icon: typeof AlignLeft }> = {
  LEFT: { label: "Left", icon: AlignLeft },
  CENTER: { label: "Center", icon: AlignCenter },
  RIGHT: { label: "Right", icon: AlignRight },
  FULL: { label: "Full width", icon: StretchHorizontal },
};

/** A row of icon buttons for left, center, right or full width. It sits right next to the thing it moves. */
function AlignPicker({ label, value, options, onChange, disabled }: { label: string; value: Align; options: Align[]; onChange: (value: Align) => void; disabled?: boolean }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold text-neutral-600">{label}</p>
      <div role="radiogroup" aria-label={label} className="inline-flex gap-1 rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] p-1">
        {options.map((option) => {
          const { label: text, icon: Icon } = ALIGN_META[option];
          const on = value === option;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => onChange(option)}
              className={`flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold transition-colors disabled:opacity-50 ${on ? "bg-brand text-white shadow-sm" : "text-neutral-600 hover:bg-white"}`}
            >
              <Icon className="size-3.5" />
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}
const palettes = [
  { name: "Warm", background: "#F3F6FF", surface: "#FFFFFF", text: "#0B1020" },
  { name: "Stone", background: "#EAE7E0", surface: "#FFFFFF", text: "#0B1020" },
  { name: "Mist", background: "#EDF2F2", surface: "#FFFFFF", text: "#172B2B" },
  { name: "Blush", background: "#F7ECEB", surface: "#FFFFFF", text: "#302020" },
] as const;

export function LeadFormBuilder({
  form,
  initial,
  initialAssets,
  turnstileReady,
  pipelines,
  initialPipelineId,
  routing,
}: {
  form: {
    id: string;
    name: string;
    kind: LeadFormKind;
    status: string;
    sourceId: string;
    sourceName: string;
  };
  initial: LeadFormDefinition;
  initialAssets: { kind: "LOGO" | "HERO" | "INLINE"; version: number }[];
  turnstileReady: boolean;
  pipelines: { id: string; name: string; isDefault: boolean }[];
  initialPipelineId: string;
  routing: RoutingProps;
}) {
  const router = useRouter();
  const [draft, setDraft] = React.useState(initial);
  const [status, setStatus] = React.useState(form.status);
  const [pipelineId, setPipelineId] = React.useState(initialPipelineId);
  const [pipelineSaving, setPipelineSaving] = React.useState(false);
  const [destination, setDestination] = React.useState(routing.destination);
  const [shareUrl, setShareUrl] = React.useState("");
  const [panel, setPanel] = React.useState<Panel>("fields");
  const [device, setDevice] = React.useState<"desktop" | "phone">("desktop");
  const [selectedId, setSelectedId] = React.useState<string>(
    initial.fields[0]?.id ?? "",
  );
  const [dirty, setDirty] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const [assetVersions, setAssetVersions] = React.useState<
    Record<string, number>
  >(
    Object.fromEntries(
      initialAssets.map((asset) => [asset.kind, asset.version]),
    ),
  );
  const [uploading, setUploading] = React.useState<string | null>(null);
  const editable = status === "DRAFT";
  React.useEffect(() => {
    setShareUrl(`${window.location.origin}/f/${form.id}`);
  }, [form.id]);
  React.useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);
  function change(next: LeadFormDefinition) {
    setDraft(next);
    setDirty(true);
  }
  function updateContent(patch: Partial<LeadFormDefinition>) {
    change({ ...draft, ...patch });
  }
  function updateField(id: string, patch: Partial<LeadFormField>) {
    const target = draft.fields.find((item) => item.id === id);
    let fields = draft.fields.map((item) => (item.id === id ? { ...item, ...patch } : item));
    // If the answers a follow-up depends on change or disappear, drop that condition instead of saving a broken one.
    if (target && patch.options) {
      const choices = new Set(patch.options.map((option) => option.trim()));
      fields = fields.map((item) =>
        item.showWhen?.fieldKey === target.key && !choices.has(item.showWhen.value) ? { ...item, showWhen: null } : item,
      );
    }
    change({ ...draft, fields });
  }
  function addField(type: LeadFormField["type"], preset?: "YESNO" | "WHATSAPP_OPTIN") {
    if (draft.fields.length >= 20)
      return toast.error("A form can have up to 20 fields");
    if (preset === "WHATSAPP_OPTIN" && draft.fields.some((item) => item.key === "whatsapp_optin"))
      return toast.error("This form already asks for WhatsApp permission");
    const id = `field_${newId()}`;
    const label = preset === "YESNO" ? "Yes / No question" : preset === "WHATSAPP_OPTIN" ? "I agree to be messaged on WhatsApp about my enquiry" : (addable.find((item) => item.type === type && !item.preset)?.label ?? "Field");
    const next: LeadFormField = {
      id,
      key: preset === "WHATSAPP_OPTIN" ? "whatsapp_optin" : `custom_${id.slice(6, 18).replaceAll("-", "")}`,
      type,
      label,
      placeholder: "",
      required: false,
      options: preset === "YESNO" ? ["Yes", "No"] : type === "SELECT" ? ["Option 1", "Option 2"] : [],
    };
    change({ ...draft, fields: [...draft.fields, next] });
    setSelectedId(id);
  }

  /** A follow-up question that appears only when [source] is answered [value]. It goes right under the question it depends on. */
  function addFollowUp(source: LeadFormField, value: string) {
    if (draft.fields.length >= 20)
      return toast.error("A form can have up to 20 fields");
    const id = `field_${newId()}`;
    const answerLabel = source.type === "CHECKBOX" ? (value === "true" ? "checked" : "unchecked") : value;
    const next: LeadFormField = {
      id,
      key: `custom_${id.slice(6, 18).replaceAll("-", "")}`,
      type: "TEXT",
      label: `Follow-up for ${answerLabel}`,
      placeholder: "",
      required: false,
      options: [],
      showWhen: { fieldKey: source.key, operator: "EQUALS", value },
    };
    let insertAt = draft.fields.findIndex((item) => item.id === source.id) + 1;
    while (insertAt < draft.fields.length && draft.fields[insertAt].showWhen?.fieldKey === source.key) insertAt += 1;
    const fields = [...draft.fields];
    fields.splice(insertAt, 0, next);
    change({ ...draft, fields });
    setSelectedId(id);
  }
  function reorderField(from: number, to: number) {
    const next = arrayMove(draft.fields, from, to)
    // A follow-up has to stay below the question it depends on.
    const broken = next.some((item, position) => item.showWhen && next.findIndex((other) => other.key === item.showWhen!.fieldKey) >= position)
    if (broken) return toast.error("A follow-up question has to stay below the question it depends on")
    change({ ...draft, fields: next })
  }
  function duplicateField(id: string) {
    if (draft.fields.length >= 20) return toast.error("A form can have up to 20 fields")
    const index = draft.fields.findIndex((item) => item.id === id)
    const source = draft.fields[index]
    if (!source || source.key === "email" || source.key === "consent") return
    const copyId = `field_${newId()}`
    const copy: LeadFormField = { ...source, id: copyId, key: `custom_${copyId.slice(6, 18).replaceAll("-", "")}`, label: `${source.label} (copy)`.slice(0, 100), options: [...source.options] }
    const fields = [...draft.fields]
    fields.splice(index + 1, 0, copy)
    change({ ...draft, fields })
    setSelectedId(copyId)
  }
  function changeType(id: string, type: LeadFormField["type"]) {
    const target = draft.fields.find((item) => item.id === id)
    if (!target || target.type === type) return
    let fields = draft.fields.map((item) =>
      item.id === id ? { ...item, type, options: type === "SELECT" ? (item.options.length >= 2 ? item.options : ["Option 1", "Option 2"]) : [], placeholder: type === "CHECKBOX" || type === "SELECT" ? "" : item.placeholder } : item,
    )
    // Questions that depended on this one only make sense while it is a Dropdown or Checkbox.
    fields = fields.map((item) => (item.showWhen?.fieldKey === target.key ? { ...item, showWhen: null } : item))
    change({ ...draft, fields })
  }
  function restoreConsent() {
    const id = `consent_${newId()}`
    change({
      ...draft,
      fields: [...draft.fields, { id, key: "consent", type: "CHECKBOX", label: "I agree to receive marketing emails", placeholder: "", required: true, options: [] }],
    })
    setSelectedId(id)
  }
  function deleteField(id: string) {
    if (
      form.kind === "SIGNUP" &&
      draft.fields.some((item) => item.id === id && item.key === "consent")
    )
      return;
    const removed = draft.fields.find((item) => item.id === id);
    // Follow-ups that depended on the removed question become normal questions again.
    const next = draft.fields
      .filter((item) => item.id !== id)
      .map((item) => (removed && item.showWhen?.fieldKey === removed.key ? { ...item, showWhen: null } : item));
    change({ ...draft, fields: next });
    setSelectedId(next[0]?.id ?? "");
  }
  async function choosePipeline(next: string) {
    const previous = pipelineId;
    setPipelineId(next);
    setPipelineSaving(true);
    try {
      const result = await setLeadFormPipeline(form.id, next || null);
      if (result.ok) toast.success(result.data?.pipelineName ? `New leads from this form will join “${result.data.pipelineName}”` : "New leads from this form will wait in your Leads list until you add them to a pipeline");
      else {
        setPipelineId(previous);
        toast.error(result.message ?? "Could not change the pipeline");
      }
    } catch {
      setPipelineId(previous);
      toast.error("Could not reach the server. The pipeline was not changed.");
    } finally {
      setPipelineSaving(false);
    }
  }
  function save() {
    startTransition(async () => {
      const result = await saveLeadFormDefinition(form.id, draft);
      if (result.ok) {
        setDirty(false);
        toast.success("Draft saved");
      } else toast.error(result.message ?? "Could not save the form");
    });
  }
  function changeStatus(next: "PUBLISHED" | "PAUSED" | "DRAFT") {
    startTransition(async () => {
      if (next === "PUBLISHED" && dirty) {
        const saved = await saveLeadFormDefinition(form.id, draft);
        if (!saved.ok) {
          toast.error(saved.message ?? "Save the form before publishing");
          return;
        }
        setDirty(false);
      }
      const result = await changeLeadFormStatus(form.id, next);
      if (!result.ok) {
        toast.error(result.message ?? "Could not update the form");
        return;
      }
      setStatus(next);
      toast.success(
        next === "PUBLISHED"
          ? "Form is live"
          : next === "PAUSED"
            ? "Form paused"
            : "Ready to edit",
      );
      router.refresh();
    });
  }
  async function copy(value: string, label: string) {
    if (await copyText(value)) toast.success(`${label} copied`);
    else toast.error("Could not copy. Select and copy the text instead.");
  }
  // One file picker for all three image slots. It is display:none (not visually hidden), so choosing a
  // file never moves focus or scroll position and cannot add blank space to the page.
  const fileInput = React.useRef<HTMLInputElement>(null);
  const pendingKind = React.useRef<"LOGO" | "HERO" | "INLINE" | null>(null);
  async function upload(kind: "LOGO" | "HERO" | "INLINE", file?: File) {
    if (!file) return;
    setUploading(kind);
    const data = new FormData();
    data.set("image", file);
    try {
      const result = await uploadLeadFormAsset(form.id, kind, data);
      if (!result.ok) toast.error(result.message ?? "Could not upload image");
      else {
        setAssetVersions((current) => ({ ...current, [kind]: Date.now() }));
        toast.success(
          `${kind === "LOGO" ? "Logo" : kind === "HERO" ? "Cover image" : "Content image"} uploaded`,
        );
      }
    } catch {
      toast.error("Could not upload image");
    } finally {
      setUploading(null);
    }
  }
  async function removeAsset(kind: "LOGO" | "HERO" | "INLINE") {
    setUploading(kind);
    try {
      const result = await removeLeadFormAsset(form.id, kind);
      if (!result.ok) toast.error(result.message ?? "Could not remove image");
      else
        setAssetVersions((current) => {
          const next = { ...current };
          delete next[kind];
          return next;
        });
    } catch {
      toast.error("Could not remove image");
    } finally {
      setUploading(null);
    }
  }
  const logoUrl = assetVersions.LOGO
    ? `/api/forms/assets/${form.id}/logo?v=${assetVersions.LOGO}`
    : undefined;
  const heroUrl = assetVersions.HERO
    ? `/api/forms/assets/${form.id}/hero?v=${assetVersions.HERO}`
    : undefined;
  const inlineUrl = assetVersions.INLINE
    ? `/api/forms/assets/${form.id}/inline?v=${assetVersions.INLINE}`
    : undefined;
  return (
    <div className="mx-auto max-w-[1530px] space-y-5 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDE5F7] pb-5">
        <div>
          <Link
            href="/dashboard/forms"
            className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            All forms
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {form.name}
            </h1>
            <span className="rounded-full border border-[#DCE3F5] bg-[#ECF1FF] px-2.5 py-1 text-[11px] font-semibold text-neutral-700">
              {status === "DRAFT" ? "Draft" : status.toLowerCase()}
            </span>
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            {form.kind === "UNSUBSCRIBE" ? (
              "Confirmed requests stop future campaign emails. No sales lead is created."
            ) : (
              <>
                Source:{" "}
                <Link
                  href={`/dashboard/leads?source=${form.sourceId}`}
                  className="font-semibold text-neutral-700 underline-offset-2 hover:underline"
                >
                  {form.sourceName}
                </Link>{" "}
                ·{" "}
                {form.kind === "LEAD_CAPTURE"
                  ? "Lead capture"
                  : "Email sign-up"}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span role="status" className="text-xs text-neutral-500">
            {dirty ? "Unsaved changes" : "All changes saved"}
          </span>
          <Button
            onClick={save}
            disabled={!editable || pending || !dirty}
            className="h-10 rounded-xl bg-brand px-4 text-white hover:bg-brand-700"
          >
            {pending ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Check className="mr-2 size-4" />
            )}
            Save draft
          </Button>
          {status === "DRAFT" && (
            <Button
              onClick={() => changeStatus("PUBLISHED")}
              disabled={pending || !!uploading}
              className="h-10 rounded-xl bg-brand px-4 text-white hover:bg-brand-700"
            >
              <Send className="mr-2 size-4" />
              Publish
            </Button>
          )}
          {status === "PUBLISHED" && (
            <Button
              onClick={() => changeStatus("PAUSED")}
              disabled={pending}
              variant="outline"
              className="h-10 rounded-xl"
            >
              <Pause className="mr-2 size-4" />
              Pause
            </Button>
          )}
          {status === "PAUSED" && (
            <Button
              onClick={() => changeStatus("PUBLISHED")}
              disabled={pending}
              className="h-10 rounded-xl bg-brand text-white hover:bg-brand-700"
            >
              <Send className="mr-2 size-4" />
              Resume
            </Button>
          )}
          {status !== "DRAFT" && (
            <Button
              onClick={() => changeStatus("DRAFT")}
              disabled={pending}
              variant="outline"
              className="h-10 rounded-xl"
            >
              <Pencil className="mr-2 size-4" />
              Edit draft
            </Button>
          )}
        </div>
      </header>
      {!editable && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          This form is read-only while it is {status.toLowerCase()}. Select Edit
          draft to change its design; the public link will stop accepting
          responses until you publish again.
        </p>
      )}
      {status === "DRAFT" && (
        <p className="rounded-xl border border-[#DCE3F5] bg-[#F5F8FF] px-4 py-3 text-xs text-neutral-600">
          {form.kind === "LEAD_CAPTURE"
            ? "This is a private draft. Save and publish when it is ready to collect enquiries."
            : form.kind === "SIGNUP"
              ? "Sign-ups are confirmed by email before marketing consent becomes active. A required consent checkbox is needed."
              : "Unsubscribe requests are confirmed by email before future campaign sends are stopped."}
        </p>
      )}
      {status !== "DRAFT" && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Share your form
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                {status === "PUBLISHED"
                  ? form.kind === "LEAD_CAPTURE"
                    ? "People with this link can submit an enquiry."
                    : form.kind === "SIGNUP"
                      ? "People with this link can request to join your email audience."
                      : "People with this link can request to stop marketing emails."
                  : "This link is currently paused and cannot accept responses."}
              </p>
            </div>
            {status === "PUBLISHED" && shareUrl && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800 hover:underline"
              >
                Open live form <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-neutral-600">
                Shareable link
              </p>
              <div className="flex gap-2">
                <input
                  readOnly
                  aria-label="Shareable form link"
                  value={shareUrl}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-[#DCE3F5] bg-[#F5F8FF] px-3 text-xs text-neutral-700"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => copy(shareUrl, "Link")}
                  disabled={!shareUrl}
                  aria-label="Copy form link"
                  className="rounded-lg"
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-neutral-600">
                Embed on your website
              </p>
              <div className="flex gap-2">
                <input
                  readOnly
                  aria-label="Form embed code"
                  value={
                    shareUrl
                      ? `<iframe src="${shareUrl}" title="${form.name.replaceAll('"', "&quot;")}" width="100%" height="740" style="border:0" loading="lazy"></iframe>`
                      : ""
                  }
                  className="h-10 min-w-0 flex-1 rounded-lg border border-[#DCE3F5] bg-[#F5F8FF] px-3 font-mono text-[10px] text-neutral-700"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    copy(
                      `<iframe src="${shareUrl}" title="${form.name.replaceAll('"', "&quot;")}" width="100%" height="740" style="border:0" loading="lazy"></iframe>`,
                      "Embed code",
                    )
                  }
                  disabled={!shareUrl}
                  aria-label="Copy embed code"
                  className="rounded-lg"
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(380px,470px)_minmax(0,1fr)]">
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const kind = pendingKind.current;
            const file = e.target.files?.[0];
            e.target.value = "";
            if (kind) void upload(kind, file);
          }}
        />
        <section className="overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs">
          <div className="grid grid-cols-4 border-b border-[#E1E8F8] p-1.5">
            {(["fields", "content", "appearance", "privacy"] as const).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPanel(tab)}
                  aria-current={panel === tab ? "page" : undefined}
                  className={`rounded-lg px-2 py-2.5 text-xs font-semibold ${panel === tab ? "bg-brand text-white" : "text-neutral-600 hover:bg-[#ECF1FF]"}`}
                >
                  {{ fields: "Questions", content: "Message", appearance: "Design", privacy: "Privacy" }[tab]}
                </button>
              ),
            )}
          </div>
          <div className="max-h-[calc(100vh-260px)] min-h-[580px] space-y-5 overflow-y-auto p-5 sm:p-6">
            {panel === "content" && (
              <>
                {form.kind === "LEAD_CAPTURE" && (
                  <FormRoutingCard
                    formId={form.id}
                    routing={routing}
                    fields={draft.fields}
                    editable={editable}
                    onDestination={setDestination}
                    onAddFields={(added) => change({ ...draft, fields: [...draft.fields, ...added] })}
                  />
                )}
                {form.kind === "LEAD_CAPTURE" && destination === "LEADS" && pipelines.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4">
                    <Label htmlFor="form-pipeline" className="text-sm font-bold text-foreground">What happens to new leads?</Label>
                    <select
                      id="form-pipeline"
                      value={pipelineId}
                      onChange={(event) => void choosePipeline(event.target.value)}
                      disabled={pipelineSaving}
                      className="h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm text-foreground disabled:opacity-60"
                    >
                      <option value="">Wait in my Leads list (recommended)</option>
                      {pipelines.map((pipeline) => (
                        <option key={pipeline.id} value={pipeline.id}>Join {pipeline.name} straight away</option>
                      ))}
                    </select>
                    <p className="text-xs leading-5 text-neutral-500">{pipelineId ? "Everyone who submits this form joins the first stage of this pipeline automatically." : "New leads from this form wait in your Leads list. You choose when to add them to a pipeline, from the Leads page."} This choice saves by itself and only affects new submissions.</p>
                  </div>
                )}
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    The message
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Keep the promise clear and the form short.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="form-title">Heading</Label>
                  <Input
                    id="form-title"
                    value={draft.title}
                    maxLength={120}
                    onChange={(e) => updateContent({ title: e.target.value })}
                    disabled={!editable}
                  />
                  <AlignPicker
                    label="Heading position"
                    value={draft.layout.headingAlign}
                    options={["LEFT", "CENTER"]}
                    disabled={!editable}
                    onChange={(value) => change({ ...draft, layout: { ...draft.layout, headingAlign: value as "LEFT" | "CENTER" } })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="form-description">Introduction</Label>
                  <Textarea
                    id="form-description"
                    value={draft.description}
                    maxLength={500}
                    onChange={(e) =>
                      updateContent({ description: e.target.value })
                    }
                    disabled={!editable}
                    className="min-h-24"
                  />
                  <p className="text-xs text-neutral-500">
                    Use line breaks to separate short paragraphs.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="form-content-text">
                    Additional text block
                  </Label>
                  <Textarea
                    id="form-content-text"
                    value={draft.contentText}
                    maxLength={1200}
                    onChange={(e) =>
                      updateContent({ contentText: e.target.value })
                    }
                    disabled={!editable}
                    className="min-h-32"
                    placeholder="Add details, instructions, or a short note above the questions."
                  />
                  <p className="text-xs text-neutral-500">
                    This appears below the introduction. Line breaks are kept.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="form-button">Button label</Label>
                  <Input
                    id="form-button"
                    value={draft.buttonText}
                    maxLength={40}
                    onChange={(e) =>
                      updateContent({ buttonText: e.target.value })
                    }
                    disabled={!editable}
                  />
                  <AlignPicker
                    label="Button position"
                    value={draft.layout.buttonAlign}
                    options={["LEFT", "CENTER", "FULL"]}
                    disabled={!editable}
                    onChange={(value) => change({ ...draft, layout: { ...draft.layout, buttonAlign: value as "LEFT" | "CENTER" | "FULL" } })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="form-success">After submission</Label>
                  <Textarea
                    id="form-success"
                    value={draft.successMessage}
                    maxLength={300}
                    onChange={(e) =>
                      updateContent({ successMessage: e.target.value })
                    }
                    disabled={!editable}
                    className="min-h-20"
                  />
                  <p className="text-xs text-neutral-500">
                    This message will be used when submissions are enabled.
                  </p>
                </div>
              </>
            )}
            {panel === "fields" && (
              <QuestionBuilder
                kind={form.kind}
                fields={draft.fields}
                editable={editable}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onReorder={reorderField}
                onUpdate={updateField}
                onChangeType={changeType}
                onAdd={(question) => addField(question.type, question.preset)}
                onAddFollowUp={addFollowUp}
                onDuplicate={duplicateField}
                onDelete={deleteField}
                onRestoreConsent={restoreConsent}
              />
            )}
            {panel === "appearance" && (
              <>
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    Appearance
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Start with a balanced palette, then add your brand color and
                    imagery.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Canvas palette</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {palettes.map((palette) => (
                      <button
                        key={palette.name}
                        type="button"
                        onClick={() =>
                          change({
                            ...draft,
                            theme: {
                              ...draft.theme,
                              background: palette.background,
                              surface: palette.surface,
                              text: palette.text,
                            },
                          })
                        }
                        disabled={!editable}
                        className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold ${draft.theme.background === palette.background ? "border-brand" : "border-[#DCE3F5]"}`}
                      >
                        <span
                          className="size-7 rounded-lg border border-black/10"
                          style={{ background: palette.background }}
                        />
                        {palette.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#DCE3F5] p-3">
                  <div>
                    <Label htmlFor="form-accent">Button color</Label>
                    <p className="mt-1 text-xs text-neutral-500">
                      Choose your brand color.
                    </p>
                  </div>
                  <input
                    id="form-accent"
                    type="color"
                    value={draft.theme.accent}
                    onChange={(e) =>
                      change({
                        ...draft,
                        theme: { ...draft.theme, accent: e.target.value },
                      })
                    }
                    disabled={!editable}
                    className="size-10 cursor-pointer rounded-lg border-0 bg-transparent"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="form-corners">Card corners</Label>
                  <select
                    id="form-corners"
                    value={draft.theme.radius}
                    onChange={(e) =>
                      change({
                        ...draft,
                        theme: {
                          ...draft.theme,
                          radius: e.target
                            .value as LeadFormDefinition["theme"]["radius"],
                        },
                      })
                    }
                    disabled={!editable}
                    className="h-10 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 text-xs"
                  >
                    <option value="ROUNDED">Rounded</option>
                    <option value="SOFT">Soft</option>
                    <option value="SQUARE">Subtle</option>
                  </select>
                </div>
                {(["LOGO", "HERO", "INLINE"] as const).map((kind) => (
                  <div
                    key={kind}
                    className="space-y-2 rounded-xl border border-[#DCE3F5] p-4"
                  >
                    <p className="text-xs font-bold text-foreground">
                      {kind === "LOGO"
                        ? "Company logo"
                        : kind === "HERO"
                          ? "Cover image"
                          : "Image inside the form"}
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      PNG, JPEG, or WebP · up to 1.5 MB
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!editable || !!uploading}
                        onClick={() => {
                          pendingKind.current = kind;
                          fileInput.current?.click();
                        }}
                        className="inline-flex h-9 items-center rounded-lg border border-[#DCE3F5] px-3 text-xs font-semibold hover:bg-[#F1F5FF] disabled:pointer-events-none disabled:opacity-50"
                      >
                        <ImagePlus className="mr-2 size-3.5" />
                        {uploading === kind
                          ? "Uploading…"
                          : assetVersions[kind]
                            ? "Replace image"
                            : "Upload image"}
                      </button>
                      {assetVersions[kind] && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            void removeAsset(kind);
                          }}
                          disabled={!editable || !!uploading}
                          className="text-red-700"
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                    {kind === "LOGO" && (
                      <AlignPicker
                        label="Logo position"
                        value={draft.layout.logoAlign}
                        options={["LEFT", "CENTER", "RIGHT"]}
                        disabled={!editable}
                        onChange={(value) => change({ ...draft, layout: { ...draft.layout, logoAlign: value as "LEFT" | "CENTER" | "RIGHT" } })}
                      />
                    )}
                  </div>
                ))}
                {assetVersions.INLINE && (
                  <div className="space-y-3 rounded-xl border border-[#DCE3F5] p-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="inline-image-alt">
                        Image description
                      </Label>
                      <Input
                        id="inline-image-alt"
                        value={draft.inlineImageAlt}
                        maxLength={160}
                        onChange={(e) =>
                          updateContent({ inlineImageAlt: e.target.value })
                        }
                        disabled={!editable}
                        placeholder="Describe the image for screen readers"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inline-image-caption">
                        Caption (optional)
                      </Label>
                      <Input
                        id="inline-image-caption"
                        value={draft.inlineImageCaption}
                        maxLength={160}
                        onChange={(e) =>
                          updateContent({ inlineImageCaption: e.target.value })
                        }
                        disabled={!editable}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
            {panel === "privacy" && (
              <>
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    Privacy & spam protection
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-neutral-500">
                    Explain how your company handles submitted information. This
                    acknowledgement is separate from email marketing consent.
                  </p>
                </div>
                <label className="flex items-start gap-3 rounded-xl border border-[#DCE3F5] p-4 text-xs font-semibold text-neutral-800">
                  <input
                    type="checkbox"
                    checked={draft.privacy.enabled}
                    onChange={(e) =>
                      change({
                        ...draft,
                        privacy: {
                          ...draft.privacy,
                          enabled: e.target.checked,
                        },
                      })
                    }
                    disabled={!editable}
                    className="mt-0.5 size-4 accent-neutral-900"
                  />
                  Require privacy notice acknowledgement before submission
                </label>
                {draft.privacy.enabled && (
                  <div className="space-y-4 rounded-xl border border-[#DCE3F5] p-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="privacy-label">Checkbox text</Label>
                      <Input
                        id="privacy-label"
                        value={draft.privacy.label}
                        maxLength={200}
                        onChange={(e) =>
                          change({
                            ...draft,
                            privacy: {
                              ...draft.privacy,
                              label: e.target.value,
                            },
                          })
                        }
                        disabled={!editable}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="privacy-url">Privacy notice URL</Label>
                      <Input
                        id="privacy-url"
                        type="url"
                        value={draft.privacy.policyUrl}
                        maxLength={500}
                        onChange={(e) =>
                          change({
                            ...draft,
                            privacy: {
                              ...draft.privacy,
                              policyUrl: e.target.value,
                            },
                          })
                        }
                        disabled={!editable}
                        placeholder="https://yourcompany.com/privacy"
                      />
                      <p className="text-xs text-neutral-500">
                        An HTTPS link is required before publishing. The link
                        opens next to the checkbox.
                      </p>
                    </div>
                  </div>
                )}
                <div className="space-y-3 rounded-xl border border-[#DCE3F5] p-4">
                  <p className="text-xs font-bold text-foreground">
                    Spam protection
                  </p>
                  <p className="text-xs leading-5 text-neutral-600">
                    Every form already uses a hidden bot trap and submission
                    rate limit.
                  </p>
                  <label className="flex items-start gap-2.5 text-xs text-neutral-800">
                    <input
                      type="radio"
                      checked={draft.spamProtection === "STANDARD"}
                      onChange={() =>
                        change({ ...draft, spamProtection: "STANDARD" })
                      }
                      disabled={!editable}
                      className="mt-0.5"
                    />
                    Built-in protection
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-neutral-800">
                    <input
                      type="radio"
                      checked={draft.spamProtection === "TURNSTILE"}
                      onChange={() =>
                        change({ ...draft, spamProtection: "TURNSTILE" })
                      }
                      disabled={!editable || !turnstileReady}
                      className="mt-0.5"
                    />
                    <span>
                      Cloudflare Turnstile verification
                      {!turnstileReady && (
                        <span className="block text-neutral-500">
                          Available after the workspace server has Turnstile
                          keys configured.
                        </span>
                      )}
                    </span>
                  </label>
                </div>
              </>
            )}
          </div>
        </section>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xs xl:sticky xl:top-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E8F8] px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Live preview
              </h2>
              <p className="text-[11px] text-neutral-500">
                Interactive controls are disabled in the draft preview.
              </p>
            </div>
            <div className="flex gap-1 rounded-lg bg-[#ECF1FF] p-1">
              <button
                type="button"
                onClick={() => setDevice("desktop")}
                aria-label="Desktop preview"
                aria-pressed={device === "desktop"}
                className={`rounded-md p-2 ${device === "desktop" ? "bg-white text-foreground shadow-xs" : "text-neutral-500"}`}
              >
                <Laptop className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setDevice("phone")}
                aria-label="Phone preview"
                aria-pressed={device === "phone"}
                className={`rounded-md p-2 ${device === "phone" ? "bg-white text-foreground shadow-xs" : "text-neutral-500"}`}
              >
                <Smartphone className="size-4" />
              </button>
            </div>
          </div>
          <div className="max-h-[calc(100vh-260px)] overflow-auto bg-[#EDEAE4] p-3 sm:p-5">
            <div
              className={`mx-auto overflow-hidden bg-white transition-[max-width] duration-200 ease-out ${device === "phone" ? "max-w-[390px] rounded-[38px] border-[9px] border-brand shadow-xl" : "max-w-full rounded-xl shadow-sm"}`}
            >
              {device === "phone" && (
                <div className="mx-auto my-2 h-1.5 w-20 rounded-full bg-brand-700" />
              )}
              <LeadFormPreview
                definition={draft}
                logoUrl={logoUrl}
                heroUrl={heroUrl}
                inlineUrl={inlineUrl}
                compact={device === "phone"}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
