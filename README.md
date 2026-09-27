# LeadHub CRM

LeadHub is a multi-tenant lead-collection CRM. Companies sign up, connect the
places their leads come from — Meta Lead Ads, Google Forms, Microsoft Forms,
Google Ads, or any website form — and every lead lands in one place: viewable
in a dashboard, downloadable as a dated Excel/CSV sheet, and available through
a public REST API secured by API keys.

Built from `LeadHub CRM - Full Build Specification (for AI builder)`. See
[DECISIONS.md](./DECISIONS.md) for choices made where the spec was ambiguous
or where a tool's current behavior diverged from what the spec assumed.

## Stack

Next.js 15 (App Router) + React 19 + TypeScript (strict) + Prisma 6 +
PostgreSQL 16, shadcn/ui + Tailwind CSS, custom database sessions
(`node:crypto` scrypt, no JWTs), `exceljs` for Excel export, Docker Compose +
Caddy for deployment. See Section 2 of the specification for the full list
and the reasoning behind each choice.

## Project layout

```
prisma/schema.prisma        7 models: User, Session, Organization, Membership,
                             LeadSource, Lead, ApiKey
src/
  app/
    page.tsx                 landing page
    (auth)/login, /signup
    onboarding/
    privacy/, terms/
    dashboard/                sidebar shell + overview, leads, sources,
                               api-keys, settings
    api/
      health/                 liveness probe
      hooks/[token]/          generic webhook ingest (Website, Google Forms,
                               Microsoft Forms, Google Ads)
      hooks/meta/              Meta Lead Ads webhook (signature-verified)
      v1/leads/, v1/sources/   public API
  actions/                    Server Actions (auth, org, sources, api-keys,
                               leads, settings)
  components/                 shadcn/ui components + app-specific components
  lib/
    env.ts, db.ts, crypto.ts, password.ts, session.ts, auth.ts
    normalize.ts               the lead-field normalizer (most test-heavy file)
    ingest.ts, meta.ts, rate-limit.ts, timezone.ts, snippets.ts
    export/xlsx.ts, export/csv.ts, export/columns.ts
    queries/leads.ts, queries/sources.ts, queries/stats.ts
tests/unit/                  pure-logic unit tests (Vitest)
tests/integration/           route + data-rule tests against a real Postgres
e2e/                         Playwright end-to-end journey tests
scripts/                     reset-password.ts, smoke.sh
```

## Local development

```bash
cp .env.example .env
# fill in ENCRYPTION_KEY (openssl rand -base64 32) and a local DATABASE_URL

npm install
npx prisma migrate deploy   # or: npx prisma migrate dev, against a fresh DB
npm run dev
```

Open http://localhost:3000. The landing page, signup, and onboarding work
without any external service configured; Meta and Google Ads sources need
their own credentials (see the Setup tab on each source once created).

## Testing

```bash
npm run typecheck
npm run lint
npm run test:unit          # no database needed
npm run test:integration   # needs DATABASE_URL_TEST pointing at a real Postgres
npm run build
npm run test:e2e           # builds and boots the app on :3100, needs a database
```

`tests/unit/*` and the pure-logic files in `tests/integration/` (`csv`,
`meta`) run with no database. The rest of `tests/integration/` and all of
`e2e/` need a live PostgreSQL — the fastest way to get one locally is
`docker compose up db -d`.

## Deployment

### Run develop on a VPS with plain HTTP

Use the standalone `docker-compose.develop.yml` for migrations and the app
on port 3002, using `leadhub_test` in your existing `leadhub-db` container.
No new Postgres, Caddy, backups, or monitoring containers are created.

```bash
cd ~/leadhub
git fetch origin
git switch develop
git pull --ff-only origin develop
test -f .env || cp .env.example .env
nano .env
```

Set `APP_URL=http://YOUR_VPS_IP:3002`, `POSTGRES_PASSWORD` to the existing
Postgres password, and preserve your existing `ENCRYPTION_KEY`. If no key
exists, generate it with `openssl rand -base64 32`. Database passwords embedded
in the URL must be URL-encoded if they contain reserved characters.

Attach the existing database to a shared network once (its other network
connections remain intact):

```bash
docker network create leadhub-dev-net
docker network connect leadhub-dev-net leadhub-db
```

Ensure `leadhub-db` is running and contains `leadhub_test`, then:

```bash
docker compose -f docker-compose.develop.yml up -d --build
docker compose -f docker-compose.develop.yml ps -a
docker compose -f docker-compose.develop.yml logs --tail=100 migrate app
curl -f http://localhost:3002/api/health
```

Open `http://YOUR_VPS_IP:3002` (allow TCP 3002 in the VPS firewall if needed).
The migration container should exit with code 0; the app stays running.
Session cookies follow `APP_URL`'s scheme to support HTTP login for development.
Use HTTPS for a public production deployment.

If migration fails, inspect `docker compose -f docker-compose.develop.yml logs migrate`.
Do not delete database volumes to fix authentication errors. For subsequent
updates, pull `develop` and rerun the same `up -d --build` command.

### Full deployment with HTTPS

One VPS, one `docker-compose.yml`: `app` (Next.js), `db` (Postgres, internal
network only), `migrate` (runs once), `caddy` (automatic HTTPS), `backup`
(nightly `pg_dump`), `uptime-kuma` (monitoring).

```bash
# on the VPS, one time:
git clone <this repo> /opt/leadhub && cd /opt/leadhub
cp .env.example .env   # fill in every value; generate secrets with openssl rand -base64 32
docker compose up -d --build
docker compose ps      # app, db, caddy, backup, uptime-kuma running; migrate exited 0
```

Point DNS `A` records at the VPS for `DOMAIN` and `STATUS_DOMAIN` before
starting Caddy so it can issue Let's Encrypt certificates automatically.

### Sharing one Postgres container between a testing and a production database

If the VPS also hosts other apps and you'd rather run one Postgres container
for LeadHub with separate `leadhub` (production) and `leadhub_test` (testing)
databases inside it, instead of the self-contained `db` service above:

```bash
# on the VPS, one time
docker network create leadhub-net

docker run -d --name leadhub-postgres \
  --network leadhub-net \
  -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=leadhub \
  -e POSTGRES_PASSWORD="$(openssl rand -base64 32)" \
  -e POSTGRES_DB=leadhub \
  -v leadhub_pgdata:/var/lib/postgresql/data \
  --restart unless-stopped \
  postgres:16-alpine

docker exec -it leadhub-postgres psql -U leadhub -d leadhub -c "CREATE DATABASE leadhub_test;"
```

`-p 127.0.0.1:5432:5432` binds Postgres to the VPS's own loopback only — it
is never reachable from the internet, matching Section 9's rule. Then deploy
LeadHub against it with the override file, which drops the bundled `db` and
`backup` services and points the app at the shared container instead:

```bash
docker compose -f docker-compose.yml -f docker-compose.external-db.yml up -d --build
```

Back up `leadhub-postgres` yourself in that case (the bundled `backup`
service is disabled by the override) — e.g. a cron job running
`docker exec leadhub-postgres pg_dump -U leadhub leadhub | gzip > ...`.

**Developing locally against the shared `leadhub_test` database:** open an
SSH tunnel from your machine and point `DATABASE_URL` through it — Postgres's
port is never exposed publicly, so this is the only way in from outside the
VPS:

```bash
# on your local machine, kept running in its own terminal:
ssh -N -L 5433:localhost:5432 <ssh-user>@<vps-ip>
```

```bash
# in your local .env:
DATABASE_URL=postgresql://leadhub:<password>@localhost:5433/leadhub_test
DATABASE_URL_TEST=postgresql://leadhub:<password>@localhost:5433/leadhub_test
```

```bash
npx prisma migrate deploy   # applies committed migrations through the tunnel
npm run dev                 # developing locally against the real testing database
```

Always use `npx prisma migrate deploy` against both `leadhub_test` and
`leadhub` — never `prisma db push`. `db push` skips migration files and can
silently drop/recreate columns to force-match the schema, which risks data
loss the moment the database and the Prisma schema drift. `migrate deploy`
applies the same versioned, committed `.sql` files (`prisma/migrations/`) to
both databases, so testing actually verifies the exact change production
will get.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit + integration
tests, build, e2e tests and `npm audit` on every push and PR. Deploy
(`.github/workflows/deploy.yml`) runs after CI succeeds on `main`, SSHes into
the VPS, pulls and rebuilds, then runs `scripts/smoke.sh` against the live
domain. Required GitHub secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`,
`APP_DOMAIN`.

### Password reset

There is no self-service password reset in v1 (it needs an email provider).
From the VPS:

```bash
docker compose exec app node -e "require('/app/scripts/reset-password.js')"
# or, from a full checkout with dependencies installed:
npx tsx scripts/reset-password.ts <email> <newPassword>
```

### Backups

Nightly `pg_dump` to `./backups` (14 daily / 8 weekly / 6 monthly). Add an
off-site copy with `rclone` and do a monthly restore drill — see Section 11.7
of the specification.

## Security

Tenant isolation is enforced by one rule, everywhere: every query on a
tenant table (`Lead`, `LeadSource`, `ApiKey`) carries `organizationId` from
the session or API key, never from the request body or URL. See
`src/lib/auth.ts` (`requireOrg`, `authenticateApiKey`) and
`src/lib/queries/*.ts`. `tests/integration/tenant-isolation.test.ts` is the
test that proves it.

Secrets live only in environment variables (`src/lib/env.ts` validates them
with zod at startup). Meta Page tokens and Google Ads keys are AES-256-GCM
encrypted at rest (`src/lib/crypto.ts`); API keys and session tokens are
stored only as SHA-256 hashes.

## Before any real customer signs up

Replace the placeholder text on `/privacy` and `/terms` — Meta and Google
require a public privacy policy URL for their lead-ads integrations.
