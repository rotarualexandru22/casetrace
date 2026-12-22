# CaseTrace

[![CI](https://github.com/rotarualexandru22/casetrace/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/rotarualexandru22/casetrace/actions/workflows/ci.yml)

An AML transaction-monitoring rules engine with a case investigation workbench, built on synthetic data.

Rules scan transactions and raise alerts that explain why they fired. Analysts raise internal suspicious activity reports (SARs), investigate them as cases, send requests for information and pass cases to QA review. Every action is audited.

**Live demo:** https://casetrace-sable.vercel.app. The API runs on a free plan, so the first request after a quiet spell can take about a minute while the server wakes up.

**Demo accounts:** two analysts (`analyst1@example.com`, `analyst2@example.com`) and a QA reviewer (`qa@example.com`). Their shared password is published with the project's case study on the author's portfolio. All data is synthetic.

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
| `e2e` | Playwright end-to-end tests |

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
npm run dev       # web on http://localhost:3000, API on http://localhost:4000/health
```

Sign in as an analyst (`analyst1@example.com`, `analyst2@example.com`) or QA reviewer (`qa@example.com`) with the value of `DEMO_USER_PASSWORD`. The seeded admin has its own password, `ADMIN_USER_PASSWORD`.

## Environment variables

All variables live in a single `.env` file in the project root. It is never committed.

| Name | Used by | Purpose |
|---|---|---|
| `POSTGRES_USER` | Docker Compose | Local database user |
| `POSTGRES_PASSWORD` | Docker Compose | Local database password |
| `POSTGRES_DB` | Docker Compose | Local database name |
| `DATABASE_URL` | API, migrations, seed, tests | PostgreSQL connection string; percent-encode special characters in the password |
| `JWT_ACCESS_SECRET` | API | Signing key for access tokens, at least 32 random characters |
| `DEMO_USER_PASSWORD` | Seed | Password for the seeded analysts and QA reviewer, at least 12 characters |
| `ADMIN_USER_PASSWORD` | Seed | Private password for the seeded admin, at least 12 characters and different from `DEMO_USER_PASSWORD`; seeding ends open admin sessions |
| `NODE_ENV` | API | `development` (default), `test` or `production`; production enables secure cookies |
| `PORT` | API | HTTP port, default `4000` |
| `LOG_LEVEL` | API | pino log level, default `info` |
| `TRUST_PROXY_HOPS` | API | Reverse proxies in front of the API, used for client IPs; default `0` |
| `LOGIN_RATE_LIMIT` | API | Login attempts per account per 15 minutes (five times that per client IP), default `10` |
| `API_ORIGIN` | Web (Vercel) | Address the web app forwards `/api/*` to; required on Vercel, local runs use `http://localhost:4000` and `next dev` ignores this variable |
| `PROXY_SHARED_SECRET` | Web, API | Optional, at least 32 random characters, same value in both; lets the API trust the client address sent by the web proxy, which sends it only when running on Vercel |

The web app does not read the root `.env`: `API_ORIGIN` and `PROXY_SHARED_SECRET` are set in the Vercel project.

A random secret can be generated with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.

## Scripts

Run from the project root.

| Script | What it does |
|---|---|
| `npm run dev` | Starts the database, builds the shared package, then runs the API and web app together; `Ctrl+C` stops both |
| `npm run dev:api` | Builds the shared package, then starts only the API in watch mode |
| `npm run dev:web` | Builds the shared package, then starts only the Next.js dev server |
| `npm run build` | Builds shared, API and web, in that order |
| `npm run lint` | ESLint in every workspace and in `e2e` |
| `npm run typecheck` | `tsc --noEmit` in every workspace and in `e2e` |
| `npm test` | Vitest in every workspace; API tests create and drop a temporary `<database>_test` database, so the local PostgreSQL must be running |
| `npm run test:coverage` | The same tests, with line and branch coverage of the API, printed as a summary and written to `apps/api/coverage`; CI keeps the HTML report as the `api-coverage` artifact. Web pages are covered by the end-to-end tests and the shared schemas through the API tests, so coverage is reported for the API only |
| `npm run test:e2e` | Playwright tests; needs `npm run build` first, a freshly seeded database with alerts and, once, `npx playwright install chromium` |
| `npm run format` / `format:check` | Prettier write / check |
| `npm run db:up` / `db:down` | Start / stop the local PostgreSQL container |
| `npm run db:generate` | Generate a new SQL migration after changing `apps/api/src/db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations |
| `npm run db:seed` | Replace all data with the synthetic dataset (local databases only) |
| `npm run db:reset` | Drop everything, migrate and seed in one step (local databases only) |
| `npm run db:demo-reset` | Put a migrated database back to the demo's starting state: synthetic data, linked customers, demo users, default rules, demo referrals and fresh alerts, with cases, SARs and visitors' audit entries cleared; the new audit trail starts with a `demo.reset` entry (local databases only, unless run by the Reset demo database workflow) |
| `npm run db:referrals` | Add the missing demo referrals to the SAR queue; changes no existing data |
| `npm run db:links` | Add missing customer addresses, directors and owners; refuses unless the stored customers are the generated ones, and changes no existing data; customers that already have a director or owner keep theirs |
| `npm run rules:run` | Run every enabled rule over the 12 months up to the latest transaction |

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
| `GET /api/customers` | Signed in | Paginated customers; filters `search` (with `match=prefix` for names or words starting with it), `withAlerts=true`, `country`, `type`, `riskRating` |
| `GET /api/customers/:id` | Signed in | One customer with accounts |
| `GET /api/customers/:id/transactions` | Signed in | Paginated transactions, newest first; filters `from`, `to`, `channel`, `direction` |
| `GET /api/rules` | Signed in | Detection rules with their current parameters |
| `POST /api/rules/runs` | Admin | Run the rules engine, optionally over `{ from, to }` |
| `GET /api/rules/runs` | Admin | Recent engine runs |
| `GET /api/rules/performance` | Admin | Backtest figures of the stored alerts, per rule |
| `GET /api/rules/:code` | Admin | A rule with its parameter fields, defaults and version history |
| `PUT /api/rules/:code/params` | Admin | Save new parameters as the next version `{ params, expectedVersion, reason }` |
| `POST /api/rules/:code/dry-run` | Admin | Backtest stored and proposed `{ params }` without writing alerts |
| `GET /api/alerts` | Signed in | Paginated alerts; filters `status`, `ruleCode`, `typology`, `customerId`, `minScore`, `assignee` (`me`, `none`), `periodFrom`, `periodTo`; sort `score` or `activity`, `order` `desc` (default) or `asc` |
| `GET /api/alerts/:id` | Signed in | One alert with its evidence, flagged transactions and closure |
| `POST /api/alerts/:id/assign` | Analyst | Take an unreviewed alert and open it as a case named after it (AL-0030), or add it to your open case for that customer; `409` if already taken or if the customer's open case belongs to another analyst or is with QA |
| `POST /api/alerts/:id/open-case` | Analyst, owner | Open an alert already in review as a case, the same way |
| `POST /api/alerts/:id/release` | Analyst, owner | Return an alert to the queue |
| `POST /api/alerts/:id/close` | Analyst (owner, or anyone for an unassigned alert) | Close as a false positive with a reason category and a note |
| `GET /api/sars` | Signed in | Paginated SARs; `view` (`queue`, `todo`, `mine`, `all`), `status`, `source` |
| `GET /api/sars/:id` | Signed in | One SAR with its sections and alerts; a draft is visible to its author only |
| `POST /api/sars` | Analyst, admin | Start a draft about a customer; analysts may link their `alertIds`, admins give a referral `source` |
| `PUT /api/sars/:id`, `POST /api/sars/:id/discard` | Author | Save or discard a draft; a save names the `version` it was edited from |
| `POST /api/sars/:id/alerts/:alertId/remove` | Author | Take an alert out of a draft |
| `POST /api/sars/:id/submit` | Author | File the `version` shown, and take it (`destination: me`) or queue it |
| `POST /api/sars/take-next`, `/:id/take` | Analyst | Take the next or a chosen SAR from the queue; `take-next` first tops the queue up to 3 with new demo referrals and allows 6 takes a minute per account |
| `POST /api/sars/:id/assign` | Admin | Give an unopened SAR to an analyst |
| `POST /api/sars/:id/open-case` | Analyst, assignee | Open a case from the SAR, or add it to the customer's open case |
| `GET /api/cases` | Signed in | Paginated cases with days open and SLA breach; filters `status`, `priority`, `assignee` (`me`), `active`, `customerId`, `breached` |
| `GET /api/cases/:id` | Signed in | One case with customer, alerts, notes and RFIs |
| `GET /api/cases/:id/sars` | Signed in | The SARs the case investigates |
| `GET /api/cases/:id/links`, `GET /api/sars/:id/links` | Who may read the case or SAR | Customers linked to the subject, each with every reason: same address, same director or owner, or a counterparty serving at most three customers |
| `GET /api/cases/:id/transactions` | Signed in | The customer's transactions, marking those the case's alerts flagged; filter `flagged` |
| `POST /api/cases/:id/alerts`, `/start`, `/priority`, `/notes` | Analyst, owner | Add alerts, start, change priority with a reason, add a note |
| `GET /api/cases/:id/investigation` | Signed in | The investigation, money moved in the review period, suggested red flags and what blocks submission |
| `PUT /api/cases/:id/investigation/scope`, `/analysis`, `/decision` | Analyst, owner | Save a step; names the `version` it was edited from |
| `PUT /api/cases/:id/investigation/red-flags/:code` | Analyst, owner | Confirm, dismiss or reopen a red flag |
| `POST /api/cases/:id/submit` | Analyst, owner | Send the `version` shown to QA; refused while a filed SAR of the customer waits to be added |
| `GET /api/cases/:id/submissions` | Signed in | Every submitted version with its review |
| `GET /api/reviews` | Signed in | Cases waiting for QA, longest waiting first |
| `POST /api/cases/:id/review` | QA, not owner or SAR author | Approve (closes the case) or return with reasons |
| `GET /api/dashboard` | Signed in | Alerts per rule by status, open case ageing, due dates kept and missed, and dispositions, read from one snapshot |
| `GET /api/dashboard/pulse` | Signed in | Records waiting at each workflow station, alerts by month of flagged activity, and the latest audited workflow actions; the dashboard polls it every 30 seconds |
| `GET /api/cases/:id/audit` | Signed in | Audit trail of the case, its SARs and alerts |
| `POST /api/cases/:id/rfis` | Analyst, owner | Record a request for information as sent |
| `GET /api/cases/:id/rfis/:rfiId/activity` | Signed in | Account activity since the RFI |
| `POST /api/cases/:id/rfis/:rfiId/reminders`, `/response`, `/decision` | Analyst, owner | Record a due reminder, a reply, or the outcome |
| `POST /api/cases/:id/rfis/:rfiId/simulate-reply`, `/fast-forward` | Analyst, owner | Demo controls |

Authentication uses a 15-minute JWT access token and a 7-day rotating refresh token, both in httpOnly cookies. Reusing a rotated refresh token ends the whole session. Passwords are hashed with Argon2id. Logins, logouts, alert triage, every SAR, case, RFI and rule parameter change, rule dry runs and suspicious token reuse are written to an append-only audit log; the database rejects any update or delete on it.

## Web app

- **Alert queue:** filter by review state, rule, score, activity period and owner; sort and paginate. The view lives in the address bar, so it survives a reload and can be shared.
- **Evidence panel:** the finding, each rule test with the observed value beside the threshold stored on the alert, the supporting transactions and the customer profile. Partial evidence is labelled as such.
- **My work:** an analyst's open cases by due date, SARs waiting to be opened or finished, and the next SAR from the queue.
- **Triage:** assigning an alert opens it as a case named after it (AL-0030), or adds it to the analyst's open case for that customer; an unassigned alert can be closed as a false positive straight away.
- **SARs:** a queue that tops itself up with demo referrals, lists, a guided form (customer, what happened, evidence, review and file) prefilled from customer and alert data, and referrals recorded and assigned by admins.
- **Case workbench:** a case list with SLA and RFI indicators; a case page with the SARs, the alerts and their evidence, RFIs, notes, the transaction timeline with flagged payments highlighted and the customer profile.
- **Rules (admin):** every rule with its version and backtest figures; a rule page with its parameters, a dry run comparing the values in use with the proposed ones, saving with a reason once the dry run is current, and the version history.
- **Investigation and QA:** a workbench on the case page with a task list that points to the next step (start, scope, red flags, optional RFI, analysis, decision, send to QA), the task at hand and an evidence pane; a QA queue and checklist, every submitted version, and the audit trail.
- **Dashboard:** alerts per rule by status, open cases by age and priority, due dates kept and missed, and how alerts and cases were decided. Charts (Recharts) of the records waiting at each workflow station, alerts by month of flagged activity and the latest workflow actions refresh every 30 seconds; each chart has a table view, and each count opens its filtered list where one exists.
- **Linked customers:** on the case and SAR pages, other customers sharing the subject's address, a director or owner, or an uncommon counterparty, each with the reason written out, their open alerts and case. Customer profiles show the address.
- **Keyboard:** arrow keys move between alerts, `Enter` opens the evidence and `Esc` closes it.
- **Themes:** light and dark, following the system until chosen.
- **Sessions:** an expired access token is renewed once and the request replayed. Pages are guarded in the browser, because the auth cookies are scoped to `/api`; the API enforces every permission.

Money is formatted from the decimal strings with integer arithmetic, never through floating point. All times are shown in UTC.

## SARs

A SAR here is an internal report that starts an investigation. Nothing is filed with any authority.

```
draft ──► queued ──► assigned ──► opened (case)
   └──────────────────► assigned
```

- **Content:** summary, who, where and why suspicious are required; what, when and how are optional. A filed SAR cannot be changed.
- **Drafts:** adding alerts extends the draft without replacing the author's text. A save or filing based on an older copy is rejected (`stale_draft`), and an alert that has since been closed or moved can be removed.
- **Sources:** analysts write their own, from alerts or about a customer. Admins record referrals from branch staff, customer service or another team, and a set of invented referrals seeds the demo.
- **Queue:** taken by priority, then age. Two analysts asking for the next SAR receive different ones.
- **Priority:** the highest linked alert score; without alerts the author chooses.
- **Open cases:** a new SAR for a customer with an open case goes to that case's owner and joins it. Until the owner adds it, the case cannot be sent to QA.

## Cases and requests for information

An analyst opens a case from a SAR assigned to them; a customer has at most one open case. The workflow is enforced by the API:

```
open ──► in_progress ⇄ pending_rfi
             └──────► pending_qa ──► closed_reviewed | closed_escalated
                          └──────► in_progress (returned)
```

- **Priority and SLA:** the case takes the SAR's priority (from alert scores: 80+ high, 50 to 79 medium, below 50 low), which sets the due date (10, 20 or 30 days from opening). The owner can change the priority with a reason.
- **RFI timetable:** first reminder on day 5, final reminder on day 8, decision on day 10. A reply is assessed as satisfactory or insufficient; "no response" is possible only after both reminders and the due date. The current step is derived from stored dates, so no scheduler is needed.
- **Demo controls:** no emails are sent and no customer exists. "Simulate customer reply" records a prepared answer, labelled as simulated; "Fast-forward" moves one RFI to its next step. Both are audited.
- **Concurrency:** every change locks the case row, and database constraints allow one open case per customer and one open RFI per case.

All service levels and timings are invented demo values, not regulatory deadlines.

### Investigation and QA

- **Steps:** scope (the SAR in the analyst's words, review period, money in and out, top senders and receivers with 30% or more highlighted), red flags, analysis, decision.
- **Red flags:** the enabled rules run over the customer and review period with their stored thresholds and suggest flags; others are added from a catalogue. No AI is involved.
- **Outcomes:** close after review, or escalate, which needs a confirmed red flag. Escalation is simulated: nothing is filed anywhere.
- **QA:** a six-point checklist. Approval needs every check to pass and closes the case; a return needs a reason and a comment. The reviewer is neither the case owner nor a SAR author.
- **Versions:** each submission is stored with its review, and database triggers reject changes to them.

## Rules engine

Each rule is a TypeScript module with a Zod schema for its parameters and a parameterised SQL query that returns hits with evidence (a plain-language summary, the metrics, the thresholds used and the transactions involved). Thresholds are stored per rule in the database and versioned. The engine runs every enabled rule in one database transaction; each alert has a rule-specific dedupe key with a unique constraint, so running the engine again never duplicates an alert. An advisory lock allows only one run at a time.

Default thresholds (admins can tune them, see below):

| Rule | Fires when | Red flags from |
|---|---|---|
| Structuring | 3+ cash deposits between €9,000 and €9,999.99 within 7 days | [Reg. (EU) 2018/1672](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32018R1672), [AMLR (EU) 2024/1624](https://eur-lex.europa.eu/eli/reg/2024/1624/oj), [EBA risk factor guidelines](https://www.eba.europa.eu/legacy/regulation-and-policy/regulatory-activities/anti-money-laundering-and-countering-financing-1) |
| Pass-through | An individual's inflow of €2,000+ is 80%+ paid out within 24 hours, twice within 90 days (each outflow counts for one inflow only) | [FATF/Egmont/INTERPOL cyber-enabled fraud](https://www.fatf-gafi.org/en/publications/Methodsandtrends/illicit-financial-flows-cyber-enabled-fraud.html), [Europol money muling](https://www.europol.europa.eu/operations-services-and-innovation/public-awareness-and-prevention-guides/money-muling) |
| Many-to-one funnel | 10+ distinct private senders within 14 days | [FATF/Egmont/INTERPOL cyber-enabled fraud](https://www.fatf-gafi.org/en/publications/Methodsandtrends/illicit-financial-flows-cyber-enabled-fraud.html) |
| High-risk jurisdiction | Any transaction with a counterparty in a country on the FATF lists (30 Oct 2026 snapshot) | [FATF call for action](https://www.fatf-gafi.org/en/publications/High-risk-and-other-monitored-jurisdictions/call-for-action-october-2026.html), [FATF increased monitoring](https://www.fatf-gafi.org/en/publications/High-risk-and-other-monitored-jurisdictions/increased-monitoring-october-2026.html) |
| Profile deviation | Monthly turnover above 3× the declared monthly volume | [AMLR (EU) 2024/1624](https://eur-lex.europa.eu/eli/reg/2024/1624/oj), [EBA risk factor guidelines](https://www.eba.europa.eu/legacy/regulation-and-policy/regulatory-activities/anti-money-laundering-and-countering-financing-1) |
| Shell company | A business takes in €100,000+ in a quarter with no payroll, utility or tax payments and sends most funds abroad | [FATF/Egmont concealment of beneficial ownership](https://www.fatf-gafi.org/en/publications/Methodsandtrends/Concealment-beneficial-ownership.html), [FATF/Egmont TBML indicators](https://www.fatf-gafi.org/en/publications/Methodsandtrends/Trade-based-money-laundering-indicators.html) |
| P2P crypto | 8+ P2P inflows of up to €1,000 with crypto references within 7 days, then a transfer to a crypto exchange | [FATF virtual asset red flags](https://www.fatf-gafi.org/en/publications/Methodsandtrends/Virtual-assets-red-flag-indicators.html), [FATF stablecoins and unhosted wallets](https://www.fatf-gafi.org/en/publications/Virtualassets/targeted-report-stablecoins-unhosted-wallets.html) |

On the synthetic dataset every injected customer is caught by the rule for its typology, and customers without an injected typology are flagged only by the deliberate look-alikes; a test checks both against the hidden labels on every CI run. Window arithmetic is done in hours or explicit UTC calendar units, so results do not depend on the database time zone. Alert evidence is a snapshot: later runs never rewrite it.

### Tuning and backtesting

Admins change a rule's parameters on its page. The form is generated from the rule's own Zod schema (exported as JSON Schema), so it shows the same bounds the API enforces. Saving needs the version the admin started from (a stale one returns `409`) and a reason; it writes the next version to an append-only history and the audit log. New alerts carry the version that raised them; existing alerts and decided red flags never change. Saving does not run the engine. Saves and dry runs are limited to 20 a minute per account, because the demo admin account is public.

A dry run executes the rule with the stored and the proposed parameters over the synthetic year inside a read-only transaction, one at a time, and compares the hits with the hidden labels per customer: true positives (labelled with the rule's typology), other typology, false positives (no label), precision ((true + other) / flagged) and recall (true / labelled). It also counts the hits whose dedupe key is new, i.e. the alerts a real run would add. Only these totals leave the database, and only for admins.

## Deployment

| Part | Where | How it updates |
|---|---|---|
| Web | Vercel (project root `apps/web`) | Preview per pull request, production on merge |
| Database | Neon (free, Frankfurt, PostgreSQL 18) | Migrations run by the Deploy workflow before every API deploy |
| API | Render free web service (`render.yaml`) | The Deploy workflow triggers it after CI passes on `main` |

Vercel environment: `API_ORIGIN` (the Render URL) and `PROXY_SHARED_SECRET`, set for production and preview. Previews call the production demo API.

Pipeline on every merge to `main`: CI (format, lint, type-check, tests, build, fresh-database seed, end-to-end test), then **Deploy**: apply migrations to Neon over the direct connection, then trigger the Render deploy for that exact commit. Auto-deploy on Render is off, so new code never runs against an old schema.

The **Reset demo database** workflow is manual and asks for a typed confirmation (`reset demo`). It runs `db:demo-reset` against Neon, so the live demo starts over with fresh alerts and default rules, and everything visitors did is removed; the audit trail starts again with a `demo.reset` entry. Use it after visitors have changed the demo. Start it when no deploy is running (it shares the deploy queue), and if it fails, run it again: every step is safe to repeat.

The **Load demo referrals** and **Load link data** workflows are manual and only add missing rows, so the live cases stay as they are. Load link data writes nothing unless the stored customers are the generated ones, and needs the linked-entities migration applied first (the Deploy workflow applies it).

GitHub `production` environment secrets: `NEON_DIRECT_DATABASE_URL`, `RENDER_DEPLOY_HOOK_URL`, `DEMO_USER_PASSWORD`, `ADMIN_USER_PASSWORD`. Render environment: `DATABASE_URL` (Neon pooled connection); `JWT_ACCESS_SECRET` is generated by Render; `PROXY_SHARED_SECRET` matches the value in Vercel.

Render's free tier sleeps after 15 minutes without traffic; the first request afterwards can take about a minute.

## Data

All data is synthetic. No real personal data is used.

The seed generator (`apps/api/src/db/seed`) builds a repeatable dataset from a fixed seed:

- 200 customers (150 individuals, 50 businesses) across ten eurozone countries, one EUR account each
- about 56,000 transactions over twelve months (2025-11-01 to 2026-10-31): salaries, rent, bills, card spending, revenue, suppliers, payroll and taxes
- injected scenarios for seven typologies (structuring, pass-through, many-to-one funnel, high-risk jurisdiction exposure, profile deviation, shell company, P2P crypto), five customers each
- look-alike cases that should not be flagged (a single large cash deposit, a one-off windfall)
- a separate link data pass with its own seed: an address for every customer and a director and owner for every business, with shared ones planted (shell companies behind one nominee director at formation agents' addresses, money mules sharing flats) beside benign look-alikes (households, an accountant's office, a founder of two companies). It changes nothing in the dataset above

Ground-truth labels are stored in `synthetic_labels` for backtesting and are never shown in the analyst UI. Company and exchange names are generated or invented; any resemblance to real entities is unintended.
