# AgriFlow coding agreement

1. Before coding read docs/PROJECT_PLAN.md, docs/API_CONTRACT.md, docs/TEAM_OWNERSHIP.md and your docs/MEMBER_N_TASKS.md.
2. Modify only assigned modules. Coordinate shared work with Member 1.
3. Preserve the modular monolith and one shared PostgreSQL database.
4. Justify any new dependency.
5. Never independently rename shared entities, statuses, permissions or contracts.
6. Reuse the shared components and tokens. Use functional React components with accessible loading, error and empty states.
7. Write strict TypeScript with explicit contracts and no any. Use clear names and small functions.
8. Validate all inputs on the backend. Use appropriate status codes and safe error responses.
9. Enforce role permissions and record ownership on the server and guard browser routes. Never hardcode secrets. Follow least privilege.
10. Use transactions for critical workflows, indexed foreign keys and idempotent writes. Avoid N+1 queries.
11. Never fake completed functionality or successful transactions. Return 501 for planned operations.
12. Never hardcode business metrics. Label development assumptions.
13. Preserve other members' code and local changes.
14. Before committing run npm run lint, npm run typecheck, npm run test and npm run build. Use the database suite on seeded development data.
15. Document proposed shared changes, architecture, affected folders, setup, decisions and tradeoffs.
16. Prefer small, functional commits.
17. Never reset, force-push or overwrite other members' work.
18. Prioritize complete workflows over unnecessary features. Keep solutions simple, production-oriented and free of duplication.
