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

## Data

All data is synthetic. No real personal data is used.
