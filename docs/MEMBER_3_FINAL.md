# Member 3 implementation guide

## Architecture and setup

Use Node 24 and the root README. Run npm ci, npm run db:generate, npm run db:migrate and npm run db:seed only after configuring a disposable local development database. Run npm run dev. Vite proxies /api/v1 to Express. Log in using the seed aliases and local DEMO_PASSWORD. For verification set RUN_DB_TESTS=true in the test shell with the isolated DATABASE_URL. Run npm run lint, npm run typecheck, npm run test and npm run build.

The module folders under apps/api/src/modules and apps/web/src/features share names. Fleet owns asset profiles. Finance owns invoice evidence, settlement, ledgers and Decimal helpers. Dashboard provides period aggregation used by reports. Maintenance owns repair commands and the local Workspace and Action React components reused by inventory, tools, payroll and subsidies. The latter module includes loans. Shared routes, Prisma schema, migrations and startup remain under core ownership.

```mermaid
flowchart LR
  UI[React Query] --> API[Express permissions and Zod]
  API --> Services[Domain services]
  Services --> PG[(Prisma and PostgreSQL)]
  Jobs --> Core[Core completion ports]
  Core --> PG
  Services --> Scheduling[Allocation disruption]
  Scheduling --> PG
  Reports --> Dashboard
```

```mermaid
erDiagram
  Farmer ||--o{ Invoice : billed
  Invoice ||--|{ InvoiceLine : contains
  Job ||--o| InvoiceLine : charged
  Job ||--o| OperatorTimesheet : worked
  PayrollRecord o|--o{ OperatorTimesheet : approves
  Payment ||--|{ PaymentAllocation : allocates
  Invoice ||--o{ PaymentAllocation : receives
  Equipment ||--o{ Breakdown : suffers
  Equipment ||--o{ MaintenanceRecord : requires
  RepairTask ||--o{ RepairPartUsage : consumes
  StockMovement ||--o| RepairPartUsage : traces
  ToolRental ||--o| Deposit : holds
  Deposit ||--o| Refund : releases
  Equipment ||--o{ SubsidyClaim : funds
  Equipment ||--o{ Loan : finances
  Loan ||--o{ LoanInstallment : schedules
```

## Routes and operations

All API paths below follow /api/v1. Existing collection and detail reads keep their resource permissions. Mutation bodies use the strict schemas in the indicated modules.

| Browser | API |
|---|---|
| /fleet and /fleet/:id | /equipment and Fleet actions in MEMBER_3_FLEET.md |
| /finance and /finance/invoices and /finance/invoices/:id | GET /invoices, /invoices/summary, /invoices/:id and POST /invoices/:id/issue or /void |
| /finance/payments and /finance/khata | GET and POST /payments, GET /khata, /khata/farmers, /khata/farmers/:id, /khata/villages and POST /invoices/:id/credit or /remind |
| /finance/deposits | GET /deposits |
| /dashboard | GET /dashboard/overview with from and to |
| /maintenance, /mechanic, /mechanic/tasks/:id, /breakdowns | GET /maintenance/work and POST /maintenance, /maintenance/task, /breakdowns |
| /inventory | GET /inventory/stock and POST /inventory, /inventory/move |
| /tools, /tools/rentals, /tools/checkout, /tools/returns, /tools/overdue | GET /tool-rentals/desk and POST /tools, /tool-rentals, /tool-rentals/:id/return |
| /payroll | GET /payroll/desk and POST /payroll, /payroll/pay |
| /subsidies | GET /subsidies/desk and POST /subsidies, /subsidies/status, /loans, /loans/installment, /loans/pay |
| /reports and its machines, villages and utilization pages | GET /reports/machines, /reports/villages, /reports/utilization with inclusive IST dates. The reserved bare API /reports remains 501. |

## Transactions and calculations

```mermaid
sequenceDiagram
  participant J as Jobs
  participant C as Core ports
  participant D as PostgreSQL
  participant F as Finance
  J->>D: Lock, confirm and transition job
  J->>C: Complete booking and record usage with tx
  C->>D: Release allocation, update meter, flag service, write draft, line, time and audit
  J->>D: Save usage markers and commit
  F->>D: Owner locks draft and verifies evidence
  F->>D: Issue with due date in separate transaction
  F->>D: Lock key and invoices, post allocations and update credit
```

Member 2 sends CompletedJob in the original transaction. Member 1 binds one receiver. See MEMBER_3_INVOICING.md for the exact dependencies. Price is the booking snapshot. Hourly quantity is meter difference less approved non-billable engine time. Acreage uses actual area. Invoice totals round once after tax. An exact receipt retry returns the stored receipt. Changed amounts, dates or allocations conflict. Only posted allocations reduce dues. Cash and UPI entries document funds received externally.

```mermaid
flowchart LR
  Fault --> Disrupt[Core invalidates allocation]
  Disrupt --> Assign --> Start --> Consume --> Submit --> Inspect
  Inspect --> Fleet[Explicit Fleet return check]
  Checkout --> Hold[Hold deposit] --> Return --> Assess
  Assess --> Refund
  Assess --> Bill
```

Repair tasks have one cause. Verification records labour once and updates service readings. Signed stock movements determine quantity. The latest receipt price values consumption, and its expense is recorded once. Tool rental and lateness round up by started 24-hour blocks. Damage is the only deposit deduction assumed. Refund and extra damage are the positive differences in opposite directions. Rental invoices use immediate due dates. Verify these business choices before deployment. Physical cash movement occurs outside the app.

Wages use approved timesheet hours multiplied by the captured hourly rate. Payroll approval includes eligible verified jobs completed in the selected IST period. Subsidy expectation equals purchase times percentage divided by 100. Document keys are references. Claims retain application metadata and stage amounts in AuditLog. Loan outstanding sums scheduled unpaid installments. No interest or amortization assumptions are applied.

## Boundaries

Reports use completed job dates, issue dates, receipt dates and expense dates independently. Village balances refer to invoices issued in the range, including later posted allocations. Machine capacity is 24 hours per selected day per currently active powered asset. Billable hours proxy productive hours. Downtime from record lifetimes is approximate, may overlap, and service alerts can predate physical downtime. Idle is clamped at zero. Asset retirement filters and missing legacy measurements can affect comparisons. Dashboard aggregation and client-side report pagination are intended for demo volumes. Some KPI links open a general module. Normalized equipment profiles, immutable service units, dedicated claim fields, verified downtime intervals, failed repair rework and damaged tool clearance need follow-up. Existing zero-quantity and missing operator time behavior remains under core ownership.

Check MEMBER_3_PROGRESS.md for executed tests and integration evidence. No new schema or runtime dependency was added.

## Verification

Local PostgreSQL suite passed 172 tests in 47 files at the reporting checkpoint. Chrome tested page refresh at 1440 and 390 pixels. API tests cover actual repair, rental settlement, claim and EMI writes. The completion test pays an issued job in two installments and approves its four working hours in a separate fixture period. Chrome downloaded machines.csv and rendered a seeded receipt PDF. See progress for CI checkpoints.


## Files changed since P0.3 merge 43a280d

- `apps/api/src/modules/dashboard/dashboard.routes.ts`
- `apps/api/src/modules/dashboard/overview.test.ts`
- `apps/api/src/modules/dashboard/overview.ts`
- `apps/api/src/modules/finance/finance.controller.ts`
- `apps/api/src/modules/finance/finance.routes.ts`
- `apps/api/src/modules/finance/finance.service.ts`
- `apps/api/src/modules/finance/finance.validation.ts`
- `apps/api/src/modules/finance/ledger.ts`
- `apps/api/src/modules/finance/operations.ts`
- `apps/api/src/modules/finance/payment-validation.test.ts`
- `apps/api/src/modules/finance/payments.integration.test.ts`
- `apps/api/src/modules/finance/verified-usage.integration.test.ts`
- `apps/api/src/modules/inventory/inventory.routes.ts`
- `apps/api/src/modules/inventory/stock.integration.test.ts`
- `apps/api/src/modules/inventory/stock.ts`
- `apps/api/src/modules/maintenance/maintenance.routes.ts`
- `apps/api/src/modules/maintenance/repairs.test.ts`
- `apps/api/src/modules/maintenance/repairs.ts`
- `apps/api/src/modules/payroll/payroll.routes.ts`
- `apps/api/src/modules/payroll/wages.ts`
- `apps/api/src/modules/reports/analytics.integration.test.ts`
- `apps/api/src/modules/reports/analytics.ts`
- `apps/api/src/modules/reports/reports.routes.ts`
- `apps/api/src/modules/subsidies/funds.integration.test.ts`
- `apps/api/src/modules/subsidies/funds.ts`
- `apps/api/src/modules/subsidies/subsidies.routes.ts`
- `apps/api/src/modules/tools/rentals.integration.test.ts`
- `apps/api/src/modules/tools/rentals.test.ts`
- `apps/api/src/modules/tools/rentals.ts`
- `apps/api/src/modules/tools/tools.routes.ts`
- `apps/web/src/features/breakdowns/pages.tsx`
- `apps/web/src/features/dashboard/pages.tsx`
- `apps/web/src/features/finance/CreditActions.tsx`
- `apps/web/src/features/finance/Settlement.tsx`
- `apps/web/src/features/finance/pages.tsx`
- `apps/web/src/features/finance/routes.tsx`
- `apps/web/src/features/inventory/pages.tsx`
- `apps/web/src/features/maintenance/Workspace.tsx`
- `apps/web/src/features/maintenance/pages.tsx`
- `apps/web/src/features/payroll/pages.tsx`
- `apps/web/src/features/reports/csv.test.ts`
- `apps/web/src/features/reports/csv.ts`
- `apps/web/src/features/reports/pages.tsx`
- `apps/web/src/features/subsidies/pages.tsx`
- `apps/web/src/features/tools/pages.tsx`
- `docs/MEMBER_3_DEMO.md`
- `docs/MEMBER_3_FINAL.md`
- `docs/MEMBER_3_INTERVIEW.md`
- `docs/MEMBER_3_PROGRESS.md`
