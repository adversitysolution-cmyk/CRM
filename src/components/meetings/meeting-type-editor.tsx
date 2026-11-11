"use client";

import * as React from "react";
import { copyText } from "@/lib/copy-text"
import { newId } from "@/lib/client-id"
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, ExternalLink, Copy } from "lucide-react";
import {
  saveMeetingType,
  setMeetingTypePublished,
} from "@/actions/meeting-types";
import {
  meetingTypeInputSchema,
  type MeetingTypeInput,
} from "@/lib/meeting-type-definition";

const DEFAULT: MeetingTypeInput = {
  name: "Introduction call",
  description: "Tell us what you would like to discuss.",
  durationMinutes: 30,
  bufferMinutes: 10,
  minimumNoticeHours: 24,
  bookingHorizonDays: 30,
  locationType: "PHONE",
  locationDetails: "",
  questions: [],
};
const fieldClass =
  "mt-1 block h-10 w-full rounded-xl border border-[#C7D1EE] bg-white px-3 text-sm text-foreground focus:border-brand focus:outline-none";

export function MeetingTypeEditor({
  id = null,
  initial = DEFAULT,
  published = false,
  publicPath,
}: {
  id?: string | null;
  initial?: MeetingTypeInput;
  published?: boolean;
  publicPath?: string;
}) {
  const router = useRouter();
  const [value, setValue] = React.useState<MeetingTypeInput>(initial);
  const [active, setActive] = React.useState(published);
  const [pending, startTransition] = React.useTransition();
  function set<K extends keyof MeetingTypeInput>(
    key: K,
    next: MeetingTypeInput[K],
  ) {
    setValue((current) => ({ ...current, [key]: next }));
  }
  function updateQuestion(
    index: number,
    patch: Partial<MeetingTypeInput["questions"][number]>,
  ) {
    setValue((current) => ({
      ...current,
      questions: current.questions.map((question, at) =>
        at === index ? { ...question, ...patch } : question,
      ),
    }));
  }
  async function save() {
    const parsed = meetingTypeInputSchema.safeParse(value);
    if (!parsed.success) {
      toast.error(
        parsed.error.issues[0]?.message ?? "Check the meeting details",
      );
      return;
    }
    startTransition(async () => {
      const result = await saveMeetingType(id, parsed.data);
      if (!result.ok) {
        toast.error(result.message ?? "Could not save meeting type");
        return;
      }
      toast.success("Meeting type saved");
      if (!id)
        router.replace(`/dashboard/conversations/meetings/${result.data?.id}`);
      else router.refresh();
    });
  }
  function publish(next: boolean) {
    if (!id) return;
    if (next && JSON.stringify(value) !== JSON.stringify(initial)) {
      toast.error("Save your changes before publishing");
      return;
    }
    startTransition(async () => {
      const result = await setMeetingTypePublished(id, next);
      if (!result.ok) {
        toast.error(result.message ?? "Could not update publication");
        return;
      }
      setActive(next);
      toast.success(next ? "Booking page published" : "Booking page paused");
      router.refresh();
    });
  }
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#DDE5F7] pb-5">
        <div>
          <Link
            href="/dashboard/conversations/meetings"
            className="text-xs font-semibold text-neutral-500 hover:text-foreground"
          >
            ← Meetings
          </Link>
          <h1 className="mt-2 text-3xl font-extrabold text-foreground">
            {id ? "Edit meeting type" : "Create meeting type"}
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            Visitors will see these details before selecting a time.
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={save}
          className="h-10 rounded-xl bg-brand px-5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save meeting type"}
        </button>
      </div>
      <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <div>
          <h2 className="text-base font-bold text-foreground">
            Meeting details
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            Start with a clear name and one sentence explaining the call.
          </p>
        </div>
        <label className="block text-xs font-semibold text-neutral-700">
          Name
          <input
            className={fieldClass}
            value={value.name}
            maxLength={100}
            onChange={(event) => set("name", event.target.value)}
          />
        </label>
        <label className="block text-xs font-semibold text-neutral-700">
          Description
          <textarea
            className="mt-1 min-h-24 w-full rounded-xl border border-[#C7D1EE] bg-white p-3 text-sm"
            value={value.description}
            maxLength={500}
            onChange={(event) => set("description", event.target.value)}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-neutral-700">
            Duration
            <select
              className={fieldClass}
              value={value.durationMinutes}
              onChange={(event) =>
                set("durationMinutes", Number(event.target.value))
              }
            >
              {[15, 30, 45, 60, 90, 120, 180].map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} minutes
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-neutral-700">
            Location
            <select
              className={fieldClass}
              value={value.locationType}
              onChange={(event) =>
                set(
                  "locationType",
                  event.target.value as MeetingTypeInput["locationType"],
                )
              }
            >
              <option value="PHONE">Phone call</option>
              <option value="IN_PERSON">In person</option>
              <option value="EXTERNAL_LINK">External video link</option>
              <option value="VIDEO">LeadHub video</option>
            </select>
          </label>
        </div>
        {["IN_PERSON", "EXTERNAL_LINK"].includes(value.locationType) && (
          <label className="block text-xs font-semibold text-neutral-700">
            {value.locationType === "IN_PERSON"
              ? "Meeting address"
              : "HTTPS meeting link"}
            <input
              className={fieldClass}
              value={value.locationDetails}
              maxLength={500}
              onChange={(event) => set("locationDetails", event.target.value)}
            />
          </label>
        )}
        {value.locationType === "VIDEO" && (
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            LeadHub creates a private Jitsi room for each booking. Video
            bookings can be published when the server has Jitsi configured.
          </p>
        )}
      </section>
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <h2 className="text-base font-bold text-foreground">Booking rules</h2>
        <p className="mt-1 text-xs text-neutral-500">
          These rules keep your schedule realistic and prevent last-minute
          surprises.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="text-xs font-semibold text-neutral-700">
            Break after a meeting
            <select
              className={fieldClass}
              value={value.bufferMinutes}
              onChange={(event) =>
                set("bufferMinutes", Number(event.target.value))
              }
            >
              {[0, 5, 10, 15, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n} minutes
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-neutral-700">
            Minimum notice
            <select
              className={fieldClass}
              value={value.minimumNoticeHours}
              onChange={(event) =>
                set("minimumNoticeHours", Number(event.target.value))
              }
            >
              {[0, 1, 2, 4, 12, 24, 48, 72].map((n) => (
                <option key={n} value={n}>
                  {n} hours
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-neutral-700">
            Book up to
            <select
              className={fieldClass}
              value={value.bookingHorizonDays}
              onChange={(event) =>
                set("bookingHorizonDays", Number(event.target.value))
              }
            >
              {[7, 14, 30, 60, 90, 180].map((n) => (
                <option key={n} value={n}>
                  {n} days ahead
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
        <h2 className="text-base font-bold text-foreground">
          Questions for visitors
        </h2>
        <p className="mt-1 text-xs text-neutral-500">
          Name, email, and phone are asked automatically. Add only what helps
          you prepare.
        </p>
        <div className="mt-4 space-y-3">
          {value.questions.map((question, index) => (
            <div
              key={question.id}
              className="rounded-xl border border-[#E5EBFA] bg-[#F5F8FF] p-4"
            >
              <div className="flex gap-2">
                <input
                  aria-label={`Question ${index + 1}`}
                  className={fieldClass}
                  value={question.label}
                  maxLength={160}
                  onChange={(event) =>
                    updateQuestion(index, { label: event.target.value })
                  }
                />
                <button
                  type="button"
                  aria-label="Remove question"
                  onClick={() =>
                    set(
                      "questions",
                      value.questions.filter((_, at) => at !== index),
                    )
                  }
                  className="mt-1 rounded-lg p-2 text-neutral-500 hover:text-red-700"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <select
                  aria-label="Answer type"
                  value={question.type}
                  onChange={(event) =>
                    updateQuestion(index, {
                      type: event.target.value as typeof question.type,
                      options:
                        event.target.value === "SELECT"
                          ? ["Option 1", "Option 2"]
                          : [],
                    })
                  }
                  className="h-9 rounded-xl border border-[#C7D1EE] bg-white px-3 text-xs"
                >
                  <option value="TEXT">Short answer</option>
                  <option value="TEXTAREA">Long answer</option>
                  <option value="SELECT">Choice</option>
                </select>
                <label className="flex items-center gap-2 text-xs text-neutral-700">
                  <input
                    type="checkbox"
                    checked={question.required}
                    onChange={(event) =>
                      updateQuestion(index, { required: event.target.checked })
                    }
                  />
                  Required
                </label>
              </div>
              {question.type === "SELECT" && (
                <label className="mt-3 block text-xs font-semibold text-neutral-700">
                  Choices, one per line
                  <textarea
                    className="mt-1 min-h-20 w-full rounded-xl border border-[#C7D1EE] bg-white p-3 text-sm"
                    value={question.options.join("\n")}
                    onChange={(event) =>
                      updateQuestion(index, {
                        options: event.target.value.split("\n").filter(Boolean),
                      })
                    }
                  />
                </label>
              )}
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={value.questions.length >= 10}
          onClick={() =>
            set("questions", [
              ...value.questions,
              {
                id: newId(),
                label: "What would you like to discuss?",
                type: "TEXT",
                required: false,
                options: [],
              },
            ])
          }
          className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-neutral-800 disabled:opacity-50"
        >
          <Plus className="size-4" />
          Add question
        </button>
      </section>
      {id && publicPath && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Booking page
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                {active
                  ? "Published and accepting bookings"
                  : "Draft — visitors cannot book yet"}
              </p>
            </div>
            <button
              type="button"
              disabled={pending}
              onClick={() => publish(!active)}
              className="h-9 rounded-xl border border-[#C7D1EE] px-4 text-xs font-semibold text-neutral-800 disabled:opacity-50"
            >
              {active ? "Pause bookings" : "Publish booking page"}
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-[#F5F8FF] p-3">
            <span className="min-w-0 flex-1 truncate text-xs text-neutral-700">
              {publicPath}
            </span>
            <button
              type="button"
              aria-label="Copy booking link"
              onClick={async () => {
                if (await copyText(`${window.location.origin}${publicPath}`)) toast.success("Booking link copied");
                else toast.error("Could not copy. Select and copy the link instead.");
              }}
              className="rounded-lg p-1.5 text-neutral-700"
            >
              <Copy className="size-4" />
            </button>
            {active && (
              <Link
                href={publicPath}
                target="_blank"
                className="rounded-lg p-1.5 text-neutral-700"
                aria-label="Open booking page"
              >
                <ExternalLink className="size-4" />
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
