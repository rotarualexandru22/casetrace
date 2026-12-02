# CaseTrace

An AML transaction-monitoring rules engine with a case investigation workbench, built on synthetic data.

Rules scan transactions and raise alerts that explain why they fired. Analysts turn alerts into cases, investigate, send RFIs, draft SAR narratives and pass them to QA review. Every action is audited.

> Work in progress.

## Architecture

```
Browser ──► Next.js web app (Vercel)
               │  /api/* is proxied to the API, so auth cookies stay first-party
               ▼
            Express API (Render)
               │
               ▼
            PostgreSQL (Neon)
```

| Path | Contents |
|---|---|
| `apps/web` | Next.js App Router front end, TypeScript, Tailwind CSS |
| `apps/api` | Express API: business logic, auth, rules engine, audit log |
| `packages/shared` | Zod schemas and types used by both apps |

## Prerequisites

- Node.js 26 (see `.nvmrc`) and npm 11
- Docker Desktop (runs the local PostgreSQL)
- Git

## Setup

```bash
npm install
# Fill in the values in .env (see below), then:
npm run db:up
npm run db:reset  # create tables and load synthetic data
npm run dev:api   # http://localhost:4000/health
npm run dev:web   # http://localhost:3000
```

## Environment variables

All variables live in a single `.env` file in the project root. It is never committed.

| Name | Used by | Purpose |
|---|---|---|
| `POSTGRES_USER` | Docker Compose | Local database user |
| `POSTGRES_PASSWORD` | Docker Compose | Local database password |
| `POSTGRES_DB` | Docker Compose | Local database name |
| `DATABASE_URL` | API, migrations, seed, tests | PostgreSQL connection string; percent-encode special characters in the password |
| `JWT_ACCESS_SECRET` | API | Signing key for access tokens, at least 32 random characters |
| `DEMO_USER_PASSWORD` | Seed | Password for the seeded demo users, at least 12 characters |
| `NODE_ENV` | API | `development` (default), `test` or `production`; production enables secure cookies |
| `PORT` | API | HTTP port, default `4000` |
| `LOG_LEVEL` | API | pino log level, default `info` |
| `TRUST_PROXY_HOPS` | API | Reverse proxies in front of the API, used for client IPs; default `0` |
| `LOGIN_RATE_LIMIT` | API | Login attempts per IP per 15 minutes, default `10` |

A random secret can be generated with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
| `DATABASE_URL` | API, migrations, seed | PostgreSQL connection string; percent-encode special characters in the password |

## Scripts

Run from the project root.

| Script | What it does |
|---|---|
| `npm run dev:api` | Builds the shared package, then starts the API in watch mode |
| `npm run dev:web` | Starts the Next.js dev server |
| `npm run build` | Builds shared, API and web, in that order |
| `npm run lint` | ESLint in every workspace |
| `npm run typecheck` | `tsc --noEmit` in every workspace |
| `npm test` | Vitest in every workspace; API tests create and drop a temporary `<database>_test` database, so the local PostgreSQL must be running |
| `npm run format` / `format:check` | Prettier write / check |
| `npm run db:up` / `db:down` | Start / stop the local PostgreSQL container |
| `npm run db:generate` | Generate a new SQL migration after changing `apps/api/src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Replace all data with the synthetic dataset (local databases only) |
| `npm run db:reset` | Drop everything, migrate and seed in one step (local databases only) |

## API

All endpoints except `/health` live under `/api` and return JSON. Errors use one shape: `{ "error": { "code", "message", "details?" } }`.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /health` | Public | Liveness check |
| `POST /api/auth/login` | Public, rate-limited | Sign in with email and password; sets httpOnly cookies |
| `POST /api/auth/refresh` | Refresh cookie | Rotate the refresh token and issue a new access token |
| `POST /api/auth/logout` | Refresh cookie | End the session and clear cookies |
| `GET /api/auth/me` | Signed in | The current user |
| `GET /api/users` | Admin | Staff accounts |
| `GET /api/customers` | Signed in | Paginated customers; filters `search`, `country`, `type`, `riskRating` |
| `GET /api/customers/:id` | Signed in | One customer with accounts |
| `GET /api/customers/:id/transactions` | Signed in | Paginated transactions, newest first; filters `from`, `to`, `channel`, `direction` |

Authentication uses a 15-minute JWT access token and a 7-day rotating refresh token, both in httpOnly cookies. Reusing a rotated refresh token ends the whole session. Passwords are hashed with Argon2id. Logins, logouts and suspicious token reuse are written to an append-only audit log; the database rejects any update or delete on it.

## Deployment

| Part | Where | How it updates |
|---|---|---|
| Database | Neon (free, Frankfurt, PostgreSQL 18) | Migrations run by the Deploy workflow before every API deploy |
| API | Render free web service (`render.yaml`) | The Deploy workflow triggers it after CI passes on `main` |

Pipeline on every merge to `main`: CI (format, lint, type-check, tests, build, fresh-database seed), then **Deploy**: apply migrations to Neon over the direct connection, then trigger the Render deploy for that exact commit. Auto-deploy on Render is off, so new code never runs against an old schema.

The **Seed demo database** workflow is manual and asks for a typed confirmation; it loads the synthetic dataset and demo users into Neon.

GitHub `production` environment secrets: `NEON_DIRECT_DATABASE_URL`, `RENDER_DEPLOY_HOOK_URL`, `DEMO_USER_PASSWORD`. Render environment: `DATABASE_URL` (Neon pooled connection); `JWT_ACCESS_SECRET` is generated by Render.

Render's free tier sleeps after 15 minutes without traffic; the first request afterwards can take about a minute.

## Data

All data is synthetic. No real personal data is used.

The seed generator (`apps/api/src/db/seed`) builds a repeatable dataset from a fixed seed:

- 200 customers (150 individuals, 50 businesses) across ten eurozone countries, one EUR account each
- about 56,000 transactions over twelve months (2025-11-01 to 2026-10-31): salaries, rent, bills, card spending, revenue, suppliers, payroll and taxes
- injected scenarios for seven typologies (structuring, pass-through, many-to-one funnel, high-risk jurisdiction exposure, profile deviation, shell company, P2P crypto), five customers each
- look-alike cases that should not be flagged (a single large cash deposit, a one-off windfall)

Ground-truth labels are stored in `synthetic_labels` for backtesting and are never shown in the analyst UI. Company and exchange names are generated or invented; any resemblance to real entities is unintended.
