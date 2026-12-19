# Modular monolith

```mermaid
flowchart LR
  W[React and Vite] -->|REST with cookie| A[Express v1]
  A --> M[Authentication and role gates]
  M --> C[Controllers and Zod]
  C --> S[Module services]
  S --> P[Prisma transaction]
  P --> D[(PostgreSQL)]
  S --> F[Private local uploads]
  T[Shared schemas and roles] --> W
  T --> C
```

Run both apps from the repository root. Vite proxies /api to Express. One Prisma client belongs to the API. Services receive identity from a validated, revocable session. The JWT identifies the session and account. Each request checks expiry, revocation and account activation in PostgreSQL. Browser permissions drive navigation. Server-side queries enforce ownership before projecting screen data, including detail lookups.

## Directory responsibilities

- apps/web/src/app contains bootstrap, routing and providers. Layouts wrap the common workspace. Components contain shadcn-style source, forms, charts, states and navigation. Features own routes, query hooks, API functions, panels and page configuration.
- apps/api/src/app.ts mounts routers. Middleware enforces identity, utils serialize responses and lib holds Prisma, uploads, read helpers and typed ports. Each module owns its .routes, .validation, .controller, .service and .test files.
- apps/api/prisma holds the schema, ordered migrations and development-only seed. packages/shared/src owns constants, permissions, DTOs and schemas. docs, scripts and .github support onboarding and checks.

## Decisions and limitations

A single database allows callers to pass a transaction through all four integration ports. The ports have no live implementations during initialization. Each implementation must return a failure on rollback and avoid external calls inside database transactions. Shared TypeScript source is consumed through the workspace using Node's native type stripping in built API runs. Use Node 24 LTS and keep shared code erasable.

The read helper filters, sorts and paginates scoped projections in memory for small demo datasets. Before loading full operational history, push those filters into Prisma and use database counts and stable keyset pagination. Screens display DTOs with named string columns. Use typed command schemas for writes. A shared resource shell gives every feature consistent handling and leaves the domain forms to their owners.

Upload size is bounded at 5 MiB with one file per request. Storage uses random keys outside the web tree. Failed writes attempt cleanup. No public static file mount, malware scanner, media player, durable object storage, worker, live weather feed or messaging service is included. Before deployment add content decoding, retention, backups and authenticated retrieval. Production needs HTTPS, a same-origin reverse proxy, a fresh database and distinct migration and application credentials. No production demo accounts.
