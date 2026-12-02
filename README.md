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
| `npm test` | Vitest in every workspace |
| `npm run format` / `format:check` | Prettier write / check |
| `npm run db:up` / `db:down` | Start / stop the local PostgreSQL container |
| `npm run db:generate` | Generate a new SQL migration after changing `apps/api/src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Replace all data with the synthetic dataset (local databases only) |
| `npm run db:reset` | Drop everything, migrate and seed in one step (local databases only) |

## Data

All data is synthetic. No real personal data is used.

The seed generator (`apps/api/src/db/seed`) builds a repeatable dataset from a fixed seed:

- 200 customers (150 individuals, 50 businesses) across ten eurozone countries, one EUR account each
- about 56,000 transactions over twelve months (2025-11-01 to 2026-10-31): salaries, rent, bills, card spending, revenue, suppliers, payroll and taxes
- injected scenarios for seven typologies (structuring, pass-through, many-to-one funnel, high-risk jurisdiction exposure, profile deviation, shell company, P2P crypto), five customers each
- look-alike cases that should not be flagged (a single large cash deposit, a one-off windfall)

Ground-truth labels are stored in `synthetic_labels` for backtesting and are never shown in the analyst UI. Company and exchange names are generated or invented; any resemblance to real entities is unintended.
