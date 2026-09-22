# LeadHub Architecture & Data Model

What's actually built, every model and what it's for, and what's
intentionally deferred. Written for whoever picks this codebase up next —
including future-you in six months.

## Multi-tenancy

Every table that holds tenant data carries an `organizationId` and every
query is scoped by it (`WHERE organizationId = session.orgId`, enforced at
the query-builder level, not just by convention — see `requireOrg()` in
`src/lib/auth.ts`, which every dashboard page and Server Action calls
first). A `User` can belong to multiple `Organization`s via `Membership`,
though the product currently only exercises one membership per user in
practice (onboarding creates exactly one).

## Roles

`Membership.role` is one of:

| Role | Can do |
|---|---|
| `OWNER` | Everything. One per org, created at signup. |
| `ADMIN` | Everything except (nothing is currently owner-only in practice — `OWNER`/`ADMIN` are treated identically everywhere via `canManageAll` checks). |
| `MEMBER` | Full dashboard access, same as owner/admin for now. Not currently assignable from any UI — reserved for future finer-grained permissions. |
| `TELECALLER` | Scoped to `/dashboard/calls/**` only (their own queue and their own leads' detail pages). Redirected away from everything else (`requireNonTelecaller()`). Never sees other telecallers' leads unless reassigned to them. |

Platform-level super-admin (`User.isSuperAdmin`) is a separate concept from
org roles — it's for the `/admin` console (platform operator, not a
workspace member) and has nothing to do with `MemberRole`.

## Data model

### Identity & access

- **`User`** — one row per human. `passwordHash` (scrypt), `active`
  (disabling a telecaller sets this `false` and kills their sessions —
  doesn't delete them), `isSuperAdmin` (platform admin, unrelated to org
  roles).
- **`Session`** — opaque bearer token (`lh_session` cookie), hashed at
  rest, 30-day sliding expiry.
- **`Organization`** — one per tenant. `businessDescription` is the
  free-text "what do you sell" field from Settings that grounds every AI
  generation (call scripts, WhatsApp/email drafts) — without it, the AI
  prompts explicitly avoid inventing what the business does.
- **`Membership`** — join table, `User` × `Organization` with a `role`.

### Leads & the sales pipeline

- **`LeadSource`** — a configured ingestion channel (webhook, Google
  Forms, Microsoft Forms, Google Ads, Meta Lead Ads, or the public API).
  Each has a unique `token` used as its webhook credential.
- **`Lead`** — the core record. Beyond contact fields (`name`, `email`,
  `phone`, `data` — a JSON bag of whatever the source form submitted),
  it carries the whole pipeline state:
  - `stage`: `NEW → ATTEMPTED → CONTACTED → FOLLOW_UP → CONVERTED` (or
    `NOT_INTERESTED` / `LOST`).
  - `assignedToId` / `assignedAt`: which telecaller owns it. Set by
    auto-assignment on ingest (`src/lib/assignment.ts`, least-loaded
    active telecaller) or manual reassignment.
  - `nextFollowUpAt`: drives the "due" sections of the telecaller's queue
    and the daily reminder email.
  - `aiScript` / `aiScriptAt`: last generated call script, cached so it
    doesn't regenerate on every page view.
- **`CallLog`** — one row per logged call: `outcome` (Connected, Not
  answered, Busy, Switched off, Wrong number, Callback requested,
  Converted, Not interested), free-text `notes`, `stageAfter` (the stage
  the lead was moved to), and an optional scheduled `nextFollowUpAt`.
  This is the system of record for "what actually happened" — the AI
  script prompt reads recent `CallLog` rows to write follow-up-aware
  scripts ("last time we talked about X").
- **`LeadMessage`** — one row per WhatsApp or email send attempt (or
  draft, if no provider is connected — see below). `status` is `SENT`,
  `QUEUED` (drafted/logged but not actually delivered because no
  provider/SMTP is configured), or `FAILED`.
- **`LeadNote`** — a quick note not tied to a call ("spoke to their
  assistant, call back after 3pm"). Merged into the same activity
  timeline as calls and messages, sorted chronologically.

All four of `CallLog`, `LeadMessage`, `LeadNote`, plus the lead's own
history, are what `ActivityTimeline` renders — a single chronological feed
per lead, not three separate tabs.

### API & platform telemetry

- **`ApiKey`** — hashed bearer credentials for the public `/api/v1/*`
  endpoints.
- **`ApiRequestLog`** — one row per authenticated API call or webhook
  delivery (method, path, status, latency). Feeds the admin console's
  "API calls" stats. Logged fire-and-forget so a logging failure never
  breaks the request it's logging.
- **`LoginEvent`** — one row per login attempt, success or failure.
  Feeds both the admin console and the weekly performance email's
  "who logged in" context.

### Platform administration (`/admin`, separate from `/dashboard`)

- **`AdminAuditLog`** — permanent record of admin actions (currently:
  org deletion), kept even after the target org is gone.

## AI generation (`src/lib/ai-script.ts`)

Three generation functions, all grounded in the same context builder
(business description + lead's form data + recent `CallLog` history):

- `generateCallScript` — Opening, Discovery questions, Key talking
  points, Objections & responses, Next step/close. Explicitly branches
  on whether this is a first call or a follow-up (references the prior
  conversation by name if so). ~350–500 words — a full working script,
  not a summary.
- `generateWhatsAppMessage` — casual, under 70 words, first-person.
- `generateEmailDraft` — subject + body, 100–160 words.

All three fall back to a template (no AI, just business-name
substitution) when `GEMINI_API_KEY` isn't set or the API call fails —
the feature never hard-fails, it just gets less specific.

## Outbound channels — what's real vs. stubbed

| Channel | Status |
|---|---|
| **Email** | Real. `src/lib/mailer.ts` sends via SMTP (nodemailer) when `SMTP_HOST` etc. are set; logs to console instead of throwing when they're not. Used for account-deletion notices, telecaller invite credentials, and lead emails. |
| **Calling** | Stubbed. `src/lib/providers/telephony.ts` — `placeCall()` returns a clear "not configured" result until `TELEPHONY_PROVIDER` is wired to a real click-to-call API (Exotel/Knowlarity/Ozonetel/Twilio). The point of a real provider: the telecaller's browser never receives the lead's raw phone number (masked via `maskPhone()` everywhere in the UI for the `TELECALLER` role) — the provider bridges the call via a virtual number instead. |
| **WhatsApp** | Stubbed the same way. `src/lib/providers/whatsapp.ts` — `sendWhatsAppMessage()` logs the attempt as `LeadMessage.status = "QUEUED"` until `WHATSAPP_PROVIDER` is wired to a real send API. |

Both stubs are deliberately structured so wiring a real provider later is
a one-function change — nothing else in the app (actions, UI, activity
timeline) needs to know a provider exists.

## Scheduled jobs (`src/app/api/cron/*`)

Next.js doesn't run background jobs itself — these two routes need an
external scheduler (crontab, Vercel Cron, GitHub Actions) to `POST` them
with `Authorization: Bearer $CRON_SECRET`. See `.env.example` for a
crontab example.

- **`/api/cron/follow-up-reminders`** (daily, e.g. 9am) — emails each
  active telecaller their list of due/overdue follow-ups.
- **`/api/cron/performance-summary`** (weekly) — emails each org's
  owners/admins a per-telecaller stats summary (calls made, converted
  this week) and flags anyone with no logged calls in 2+ days.

In-app, the sidebar badge on "My Calls" (`getDueFollowUpCount`) gives a
telecaller a live due-count without waiting for the daily email.

## Reporting surfaces

- **`/dashboard/leads`** — the org-wide pipeline view for owners/admins:
  every lead, its stage, its assignee (with inline reassignment), and a
  one-click "assign N unassigned leads" backfill action.
- **`/dashboard/calls`** — the telecaller's own queue, grouped by
  priority (Overdue → Upcoming follow-ups → New → In progress, with
  Closed leads collapsed out of the way).
- **`/dashboard/calls/reports`** — org-wide: total calls, connection
  rate, call-outcome breakdown, pipeline funnel, and a per-telecaller
  performance table.
- **`/dashboard/calls/reports/[telecallerId]`** — one telecaller's full
  drill-down: calls/day (30d), outcome breakdown, stage progression,
  average response time (lead received → first call), overdue count,
  and their recent call notes (for quality monitoring).
- **`/admin`** — platform operator console (separate from any org):
  every client workspace, platform-wide API/login/signup stats, and the
  ability to permanently delete a client (with an audit trail and an
  email notice to the org owner).

## Deferred (explicitly out of scope for this pass)

These were requested but need their own design pass rather than being
bolted on:

- **Lead scoring / priority flags** (🔥 Hot / Warm / Cold badges,
  auto-scored on ingest from source type + form fields + budget). Needs
  a scoring model decision (rule-based vs. AI-based, and what signals
  are actually available per source type) before implementation.
- **AI lead summaries + full-text note search** ("one paragraph of
  what's happened so far", searching across all notes for e.g. "pricing
  objection"). The summary is straightforward to add once scoring lands
  in the same pass (shared UI real estate); full-text search needs a
  decision on Postgres `tsvector` vs. an external search index depending
  on expected note volume.
- **Campaigns / batch calling** ("Diwali Offer 2026 — call all
  FOLLOW_UP leads from October"). This is a new subsystem, not an
  addition to an existing one — a `Campaign` model, bulk-assignment
  rules, and a campaign-scoped dashboard. Worth scoping as its own
  feature rather than a rushed addition.

## Known constraints worth knowing

- **Rate limiting is in-memory**, per the original spec — resets on
  restart, doesn't sync across multiple app instances if ever scaled
  horizontally.
- **The DB in this dev environment sits behind an SSH tunnel** with real
  per-query latency (~150–300ms). Every query function in
  `src/lib/queries/*` is written to minimize round trips accordingly
  (batched raw SQL for admin stats, `relationLoadStrategy: "join"` for
  multi-relation includes, single-query-then-group-in-memory for the
  telecaller queue and drill-down report) — this matters less in a
  production deployment where the DB is typically co-located with the
  app, but the patterns are worth keeping regardless.
