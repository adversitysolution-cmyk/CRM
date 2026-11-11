"use client";

import * as React from "react";
import { navigationStore } from "@/lib/navigation-store"
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  ClipboardPenLine,
  Loader2,
  MailPlus,
  Plus,
  UserMinus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createLeadForm } from "@/actions/lead-forms";
import type { LeadFormKind } from "@/lib/lead-form-definition";

const kinds = [
  {
    id: "LEAD_CAPTURE",
    title: "Lead capture",
    note: "Collect enquiries directly into Leads.",
    icon: ClipboardPenLine,
  },
  {
    id: "SIGNUP",
    title: "Email sign-up",
    note: "Invite people to receive your emails.",
    icon: MailPlus,
  },
  {
    id: "UNSUBSCRIBE",
    title: "Unsubscribe",
    note: "Let subscribers request an email opt-out.",
    icon: UserMinus,
  },
] as const;

export function CreateLeadFormDialog({
  label = "Create form",
  types = [],
}: {
  label?: string;
  /** Product types, so a form for the Interested list can be tied to one. */
  types?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<LeadFormKind>("LEAD_CAPTURE");
  const [destination, setDestination] = React.useState<"LEADS" | "INTERESTED">("LEADS");
  const [typeId, setTypeId] = React.useState("");
  const [qr, setQr] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  function create(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createLeadForm({ name, kind, destination: kind === "LEAD_CAPTURE" ? destination : "LEADS", productTypeId: destination === "INTERESTED" && typeId ? typeId : null, qr });
      if (!result.ok) {
        toast.error(result.message ?? "Could not create form");
        return;
      }
      if (!result.data) {
        toast.error("Could not create form");
        return;
      }
      setOpen(false);
      { const to = `/dashboard/forms/${result.data.id}`; navigationStore.set(to); router.push(to) };
    });
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-10 rounded-xl bg-brand px-4 text-white hover:bg-brand-700">
          <Plus className="mr-2 size-4" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="border-[#DCE3F5] bg-white sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a form</DialogTitle>
          <DialogDescription>
            Start with a purpose. You can shape the fields and appearance in the
            builder.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="space-y-5 pt-2">
          <div className="grid gap-2 sm:grid-cols-3">
            {kinds.map(({ id, title, note, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setKind(id)}
                aria-pressed={kind === id}
                className={`rounded-2xl border p-3.5 text-left transition-colors active:scale-[.98] ${kind === id ? "border-brand bg-[#F1F5FF]" : "border-[#DCE3F5] hover:border-neutral-400"}`}
              >
                <Icon className="size-5 text-neutral-800" />
                <span className="mt-3 block text-xs font-bold text-foreground">
                  {title}
                </span>
                <span className="mt-1 block text-[11px] leading-4 text-neutral-500">
                  {note}
                </span>
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="lead-form-name">Form name</Label>
            <Input
              id="lead-form-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              required
              placeholder="Diwali enquiry"
              className="h-11 rounded-xl"
            />
            <p className="text-xs text-neutral-500">
              This name will also identify the form as a source in Leads.
            </p>
          </div>
          {kind === "LEAD_CAPTURE" && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Where should the answers go?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {([["LEADS", "Leads", "People you will follow up."], ["INTERESTED", "Interested list", "People waiting for a product. Not leads, never called."]] as const).map(([value, title, note]) => (
                  <label key={value} className={`cursor-pointer rounded-2xl border p-3 text-left ${destination === value ? "border-brand bg-[#F1F5FF]" : "border-[#DCE3F5] hover:border-neutral-400"}`}>
                    <input type="radio" name="destination" className="sr-only" checked={destination === value} onChange={() => setDestination(value)} />
                    <span className="block text-xs font-bold text-foreground">{title}</span>
                    <span className="mt-1 block text-[11px] leading-4 text-neutral-500">{note}</span>
                  </label>
                ))}
              </div>
              {destination === "INTERESTED" && types.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="create-form-type" className="text-xs">Which kind of product does it ask about? (optional)</Label>
                  <select id="create-form-type" value={typeId} onChange={(event) => setTypeId(event.target.value)} className="h-10 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 text-sm">
                    <option value="">Decide later</option>
                    {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                  </select>
                  <p className="text-[11px] text-neutral-500">With a type, the form can check your stock and answer straight away.</p>
                </div>
              )}
            </fieldset>
          )}
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#DCE3F5] p-3">
            <input type="checkbox" checked={qr} onChange={(event) => setQr(event.target.checked)} className="mt-0.5 size-4 accent-[#1212C8]" />
            <span>
              <span className="block text-sm font-medium">Do you want a QR code for this form?</span>
              <span className="mt-0.5 block text-[11px] leading-4 text-neutral-500">Yes makes a QR image you can print on a poster or show in a shop. Scanning it opens this form, and you can see how many people scan it.</span>
            </span>
          </label>
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={pending || !name.trim()}
              className="rounded-xl bg-brand text-white hover:bg-brand-700"
            >
              {pending ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <ArrowRight className="mr-2 size-4" />
              )}
              Open builder
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
