# LeadHub production-readiness audit

**Audit date:** 27 September 2026  
**Branch:** `develop`  
**Scope:** multi-tenant security, role journeys, lead lifecycle, notifications, email, automation, reports, realtime visibility, schema/migrations, build and dependency review.

## Verdict

The core CRM workflow is ready for a controlled production pilot after the deployment items in **Release conditions** are completed. Tenant boundaries, role permissions, telecaller-to-team handoff, qualification, pipeline reporting, notifications, email delivery, data exports and subscription reminders were exercised. No known cross-tenant data disclosure remained after the fixes in this audit.

This is not yet an unconditional internet-scale release. Distributed rate limiting, billing checkout, production cron configuration, monitoring and backup/restore validation remain operational requirements.

## Verification results

| Area | Result | Evidence |
| --- | --- | --- |
| Prisma schema | Pass | `npx prisma validate`; 25 migrations deployed to a clean PostgreSQL 15 database |
| TypeScript | Pass | `npm run typecheck` |
| Production build | Pass | `npm run build`; 42 static pages generated and all dynamic routes compiled |
| Unit tests | Pass | 14 files, 64 tests |
| Integration tests | Pass | 12 files, 38 tests, serial execution on isolated PostgreSQL |
| Browser role/security audit | Pass | 28 checks across Super Admin, Owner, Admin, Telecaller, Member and a second tenant |
| Browser handoff journey | Pass | Estimate, qualification, stage preservation, call log, team assignment and queue transfer |
| Email | Pass | Real configured SMTP recipient; `LeadMessage.status = SENT`, no provider error |
| WhatsApp | Not tested | Explicitly excluded from this audit |
| Dependency audit | Reviewed | Advisories are listed under Release conditions; no forced breaking upgrade applied |

The first integration run encountered a PostgreSQL deadlock while test files were truncating shared tables. Restarting the isolated database and running the suite with one worker produced a clean result, later expanded to 38/38 with the SQL-injection regression test. This was test cleanup contention and did not reproduce in application transactions.

## End-to-end lead journey

The rendered application was tested with two temporary organizations and all workspace roles.

1. A source webhook accepted a new lead and the Owner leads page showed it within the 10-second refresh window without a manual browser reload.
2. The Admin/Owner manually assigned the entry-stage lead to a Telecaller.
3. The Telecaller selected **Qualified**, entered a ₹7,50,000 estimate, and saved service, budget, timeline, decision-maker and qualification notes.
4. Saving the estimate and qualification no longer reset the unsaved stage choice; **Qualified** remained selected.
5. Logging the call moved the lead to the Qualified stage and transferred ownership to the least-loaded member of **IT Business Development**.
6. The lead disappeared from the Telecaller queue, remained in completed-work metrics, and appeared in the assigned Member queue.
7. Integration tests additionally verified required qualification, required lost reason, recycle date, Won value, owner report totals, duplicate ingestion and cross-tenant move rejection.

## Role and tenant audit

| Role | Verified access | Verified restrictions |
| --- | --- | --- |
| Super Admin | Platform overview, client metrics, subscription/payment view | Active-account requirement enforced |
| Owner | Workspace dashboard, all leads, pipeline board, business reports and CSV export | Tenant-scoped data only |
| Admin | Daily operations, lead/source/team/pipeline management and operational reporting | Redirected away from Owner-only business report |
| Telecaller | Personal dashboard, manually assigned queue, lead work, notifications | Cannot open organization lead list, API keys, another tenant's lead, or unassigned quotation PDF |
| Member | Personal dashboard and team-assigned queue | Sees only personally assigned leads; another tenant's lead returns 404 |

Tenant A never displayed Tenant B leads, Tenant B displayed only its own lead, and cross-tenant lead detail and stage mutation attempts were denied.

## Security fixes applied

- Enforced Owner/Admin authorization inside every source-management server action.
- Enforced Owner/Admin authorization for API-key creation and revocation.
- Restricted lead deletion to Owner/Admin.
- Restricted worker quotation downloads to quotations belonging to their currently assigned leads.
- Required active accounts for Super Admin login and protected Super Admin routes.
- Limited notification redirects to internal `/dashboard` or `/admin` paths.
- Added webhook SSRF protection: protocol validation, credential rejection, private/reserved host blocking, DNS resolution at creation and delivery, and redirect refusal.
- Removed cookie mutation from Server Component rendering. Sessions now use a reliable fixed 30-day lifetime and continue to support deletion/deactivation revocation.
- Kept all database reads and mutations scoped by organization and added regression tests for role guards.
- Verified `X-Content-Type-Options: nosniff` and CSP `frame-ancestors 'none'` in the rendered app.

## External attack review

### SQL injection

No user-input SQL concatenation path was found. Application queries use Prisma query objects or tagged-template SQL, which bind dynamic values as parameters. A real PostgreSQL regression test stored and searched for `Robert'); DROP TABLE "Lead";--`; it returned the intended lead as ordinary text and the Lead table remained intact. The only unsafe raw SQL calls are fixed table-truncation strings inside integration-test cleanup code and are not shipped as request handlers.

### XSS and malicious links

React text rendering escapes lead, note, campaign and organization content. The single `dangerouslySetInnerHTML` use generates chart CSS from code-owned chart configuration rather than CRM input. Email templates now HTML-escape staff, role and organization values. Meeting links accept only `http:` or `https:` URLs, blocking stored `javascript:` and `data:` links. Regression tests cover an `<img onerror>` payload and executable URI schemes.

The response CSP now limits content to the application, blocks plugins, restricts base URLs and form targets, prevents framing, and upgrades insecure requests in production. `X-Frame-Options`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `nosniff`, Referrer Policy and Permissions Policy are also emitted. The Next.js disclosure header is disabled.

### CSRF and cross-origin attacks

Mutation requests to browser pages pass through active middleware in `src/middleware.ts`. Unsafe requests must provide an Origin matching the application/request host. HTTP verification produced: attacker Origin `403`, missing Origin `403`, same Origin allowed through the middleware. Session cookies remain `HttpOnly`, `SameSite=Lax`, path-scoped, and `Secure` when `APP_URL` is HTTPS. Public API/webhook routes are excluded because they authenticate with API keys, unguessable source tokens or signed provider payloads rather than browser cookies.

### Resource exhaustion and SSRF

API lead ingestion is limited to 1 MB and 500 leads per request. Generic, Meta and Razorpay webhook bodies are streamed with a 256 KB hard limit, including chunked bodies. Webhook automation destinations are checked at creation and immediately before delivery, resolve DNS, reject credentials/private/reserved networks and refuse redirects.

### Session and authorization hardening

Inactive users are rejected even if an older session record still exists. All sensitive server actions enforce organization and role access at the mutation boundary. Quotation files, lead operations, source management and API-key management have explicit ownership/role checks. The multi-tenant browser and integration tests confirmed that one organization cannot read or mutate another organization's records.

## Notifications and automation

- Assignment and handoff notifications were verified for the receiving Member and outgoing Telecaller.
- SLA escalation rejects unauthenticated cron calls, notifies the assignee plus Owner/Admin, and is idempotent for the same breach.
- Subscription expiry changes the workspace to `PAST_DUE`, notifies the Owner, and creates a platform notification for the Super Admin.
- Failed automation delivery creates a visible Owner/Admin notification and preserves retry state.
- Webhook dispatch is signed, idempotency-backed, timeout-limited and revalidates the destination before delivery.
- AI draft generation and the Email composer were exercised in the rendered lead page; the email completed successfully through the configured provider.

## Realtime behavior

Operational list and dashboard pages now refresh every 10 seconds and immediately on window focus or tab visibility changes. The refresh is scoped away from lead-detail forms so it cannot wipe an in-progress call, qualification or message draft. This is safe near-realtime behavior for the current deployment model. WebSockets or server-sent events can be introduced later if sub-second updates or large concurrent teams become necessary.

## Release conditions

1. **Configure cron execution.** Set a strong `CRON_SECRET` and schedule follow-up reminders, SLA escalation, recycle/reconnect processing, subscription reminders and performance summaries. With no secret, routes correctly reject calls, but scheduled notifications do not run.
2. **Add shared rate limiting before horizontal scaling.** The current limiter is process-local. Use Redis or another shared store when more than one application instance is deployed.
3. **Complete billing checkout.** Razorpay webhook verification and subscription state exist, but the application does not yet create Razorpay checkout/orders. Until implemented, Super Admin must issue/record renewals operationally.
4. **Resolve or formally accept dependency advisories.** `npm audit --omit=dev` reports high advisories in Next's bundled PostCSS and Prisma CLI's `deepmerge-ts`, plus a moderate `uuid` advisory under ExcelJS. npm currently proposes breaking major changes or a Prisma downgrade. The vulnerable PostCSS and Prisma paths are build/tooling paths; the ExcelJS buffer API is not called by LeadHub exports. Track patched compatible releases and upgrade after regression testing rather than using `npm audit fix --force`.
5. **Production operations.** Enable centralized error logging and uptime alerts, verify encrypted database backups with a restore drill, configure SMTP sender/DNS reputation, and document incident response and secret rotation.
6. **Provider acceptance tests.** Run a production-sandbox WhatsApp test when the provider is configured. It was intentionally excluded here.
7. **TLS and reverse-proxy discipline.** Serve only through HTTPS, redirect HTTP at the proxy, allow only the real CRM host, and overwrite rather than append client-supplied `X-Forwarded-Host`, `X-Forwarded-Proto` and `X-Forwarded-For` headers. This keeps secure cookies, Origin checks, audit IPs and rate limits tied to trusted proxy data.

## Database cleanup

The tunneled test database was reset after the role journeys. Final verification showed 25 migration records, one active Super Admin, and zero organizations, memberships, leads, sessions, messages and notifications. The isolated local PostgreSQL fixtures were also destroyed after testing.
