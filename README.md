# AgriFlow

**Empowering every farmer. Optimizing every machine.**

A staff-assisted rental ERP for Dharti Agri Rentals near Indore. One React frontend talks to a modular Express API and one PostgreSQL database. Three developers work on vertical slices. Read the [project plan](docs/PROJECT_PLAN.md), [architecture](docs/ARCHITECTURE.md), [team map](docs/TEAM_OWNERSHIP.md) and [API contract](docs/API_CONTRACT.md) first.

## Fresh checkout

Install Node 24 LTS with npm and Git. Use PostgreSQL 16+ with btree_gist available or Docker Compose v2. Run from the directory containing this README. Install dependencies once at the workspace root.

```sh
npm run env:init
npm install
docker compose up -d --wait db
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

The env:init script writes a local .env from .env.example with a random JWT secret, development seed opt-in and demo password. It refuses to overwrite an existing file. The Compose password is for a disposable local database on loopback only. npm ci uses the committed lockfile for a clean installation. Prisma Client is generated on install. db:migrate deploys committed SQL without an interactive reset.

Open [AgriFlow](http://localhost:5173) and [health](http://localhost:5173/api/v1/health). Express listens on 127.0.0.1:4000 in development. Keep the hostname consistent with WEB_ORIGIN. Vite proxies /api. Use Ctrl+C to stop both applications and docker compose stop db to stop Compose without discarding records. Use npm run db:studio to inspect local data.

### Existing PostgreSQL

Skip Compose. Have an administrator create a dedicated development user and an **empty** database owned by that user. For example, run these commands in psql with administrator privileges. The password prompt avoids putting the password into SQL history.

```sql
CREATE ROLE agriflow LOGIN;
\password agriflow
CREATE DATABASE agriflow OWNER agriflow;
\connect agriflow
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

Set DATABASE_URL in .env to the PostgreSQL connection URL with the correct host, port, database and URL-encoded password. Leave APP_TIMEZONE=Asia/Kolkata. Run generate, migrate, seed and dev as above. If the server uses a different port, update only DATABASE_URL. If the API port changes, restart Vite and Express. The seed requires development mode, ALLOW_DEMO_SEED=true and an empty user table. A seed marker protects repeated runs. Use a new development database for a clean rehearsal.

## Local demo access

The password for all generated accounts is `AgriFlow-Demo24!` unless you changed DEMO_PASSWORD **before seeding**. These are fictional accounts. Farmer phones beginning 00000000 are synthetic. Never seed production or reuse demo credentials, development keys or the local database password.

| Role       | Email                                            | Start      |
| ---------- | ------------------------------------------------ | ---------- |
| Owner      | owner@demo.test                                  | /dashboard |
| Dispatcher | dispatcher1@demo.test, dispatcher2@demo.test     | /requests  |
| Operator   | operator1@demo.test through operator10@demo.test | /operator  |
| Mechanic   | mechanic1@demo.test, mechanic2@demo.test         | /mechanic  |
| Farmer     | farmer1@demo.test through farmer3@demo.test      | /farmer    |

Use operator1 and mechanic1 for assigned work. See the [demo scenario](docs/DEMO_SCENARIO.md) for the fixed July 2026 dataset and working paths. Tractor + rotavator is ₹1,000/hour, seed drill ₹900/acre, combine ₹2,000/acre and small tools ₹300/day with a ₹1,000 deposit. Wage, land conversion, service interval, reaper pricing and late-charge examples are illustrative. Machine hire uses the problem's explicit 0% scenario. Rates and rules are database records. Editing tools are planned.

## Verification

```sh
npm run lint
npm run typecheck
npm run test
npm run build
```

After migration and seed, use `RUN_DB_TESTS=true npm run test` on POSIX or `$env:RUN_DB_TESTS='true'; npm run test` in PowerShell for the full suite. Use only a dedicated demo database. These tests create sessions and race temporary allocations, then remove their own allocations. Plain npm run test skips the database-specific cases. CI enables them. npm run format runs Prettier. Production compilation writes apps/web/dist and apps/api/dist. Start the compiled API from the repository via `npm run start -w apps/api` after stopping the development server. Serve web/dist with SPA fallback and proxy /api to Express over a trusted same-origin HTTPS deployment.

## Where to work

| Directory                                     | Purpose                                                                                 |
| --------------------------------------------- | --------------------------------------------------------------------------------------- |
| apps/web/src/features                         | 24 feature folders with page configuration, components, hooks, types and REST functions |
| apps/web/src/app, layouts, components, styles | Router, providers, responsive workspaces and UI primitives                              |
| apps/api/src/modules                          | Same 24 business boundaries, routes to services and tests                               |
| apps/api/prisma, apps/api/tests               | Schema, migrations, guarded seed and integration tests                                  |
| packages/shared/src                           | Status constants, session/account types, Zod DTOs and role gates                        |
| docs, scripts, .github                        | Diagrams, onboarding, workflow, CI and ownership template                               |

Member 1 starts with [core and scheduling](docs/MEMBER_1_TASKS.md), Member 2 with [field operations](docs/MEMBER_2_TASKS.md) and Member 3 with [assets and finance](docs/MEMBER_3_TASKS.md). See [Git workflow](docs/GIT_WORKFLOW.md). Replace the commented CODEOWNERS tokens with actual usernames before enforcing reviews.

## Scope and tradeoffs

Authentication, role navigation, scoped data projections, manual requests, field-photo capture, rainfall entry and basic dashboard reads are connected. Planned actions are disabled, and reserved commands return 501. No WhatsApp delivery, scheduling engine, end-to-end execution, invoice posting, advanced reports or payroll engine is promised. Local uploads and in-memory list pagination keep the hackathon setup small. Review [architecture](docs/ARCHITECTURE.md) before scaling.

See [all pages](docs/PAGE_MAP.md), [roles and lifecycle rules](docs/ROLE_PERMISSIONS.md), [workflows](docs/WORKFLOW.md), [data model](docs/DATABASE_SCHEMA.md), [design system](docs/DESIGN_SYSTEM.md) and [traceability](docs/REQUIREMENTS_MATRIX.md).
