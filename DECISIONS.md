# Build decisions

Choices made while implementing the LeadHub specification where the spec was
ambiguous, or where the current state of a tool diverged from what the spec
assumed. Ordered roughly by build phase.

## Tooling

- **shadcn/ui CLI now defaults to "Base UI" as its primitive layer.** The spec
  assumes classic Radix-based shadcn/ui. Initialized explicitly with
  `--base radix --preset nova` to get the Radix primitives the spec's code
  patterns assume.
- **The `form` block is no longer in the shadcn registry** under that name in
  this CLI version. Hand-wrote `src/components/ui/form.tsx` matching the
  well-known shadcn Form (react-hook-form + Radix Slot) pattern instead of
  fetching it.
- **`prisma` resolved to a v8 release candidate by default** from npm at build
  time. Pinned `prisma` and `@prisma/client` to `^6` explicitly per the spec's
  "do not upgrade to Prisma 7" rule.
- **No live PostgreSQL instance is available in the build sandbox** (no Docker
  daemon). The initial migration was generated offline with
  `prisma migrate diff --from-empty --to-schema-datamodel` instead of
  `prisma migrate dev`, which produces the same SQL without needing a running
  database. It has not been run against a real Postgres yet — do that as the
  first step of deployment (`npx prisma migrate deploy`).
- **`lucide-react` no longer ships a `Facebook` brand icon** in the installed
  version. Used `Share2` as a neutral stand-in on the Meta Lead Ads source
  card; swap for a proper brand mark if desired.

## Scope for this pass

Given the size of the specification (8 build phases, full Playwright/Vitest
suites, live Meta/Google Ads integration, VPS provisioning), this pass
prioritizes a complete, correct, and polished **application** — schema, auth,
multi-tenancy, ingestion pipeline for all five source types, the public API,
Excel/CSV export, and the full dashboard + landing page UI — plus the
deployment configuration (Dockerfile, Compose, Caddyfile, CI/CD, smoke test)
and the unit test suite for the pure logic modules (`normalize`, `timezone`,
`crypto`, `password`, `api-keys`, `rate-limit`).

All unit tests (`tests/unit/*`) run and pass in this sandbox with no database
(`npm run test:unit`). `tests/integration/csv.test.ts` and
`tests/integration/meta.test.ts` are pure-logic and also run with no
database. The remaining integration tests
(`tenant-isolation`, `webhook`, `auth`, `sources`, `api-v1`, `export`) are
written against a real PostgreSQL and are verified by inspection only — this
sandbox has no Docker daemon to run one. `google-ads.test.ts` and
`meta-route.test.ts` from Section 10.3 are not yet written. Run
`npm run test:integration` against a real `DATABASE_URL_TEST` as the next
step, in CI (already wired in `.github/workflows/ci.yml`) or locally with
Docker Compose.

Playwright end-to-end tests (Section 10.4) are written in
`e2e/full-journey.spec.ts`, covering all six spec scenarios (onboarding, full
lead flow with Excel download, API key flow, isolation, auth, mobile smoke).
They need a built app and a live database and have not been run in this
sandbox; `npm run test:e2e` runs them wherever both are available.

## Runtime notes

- Rate limiting is in-memory per the spec (single container). It resets on
  restart and does not synchronize across multiple app instances — expected
  per Section 9.
- The Meta "Connect Facebook" OAuth flow (Phase 2 in the spec's roadmap) is
  **not implemented**. Version 1 connects a Page with a manually pasted Page
  ID and access token, as the spec requires for v1.
