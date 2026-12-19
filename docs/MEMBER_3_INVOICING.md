# Member 3 · P0.3 verified usage and invoices

Core 93f7630 binds lib/verified-usage.ts through lib/bootstrap.ts. This is the only receiver. Do not register a parallel receiver. It updates the meter, checks maintenance rules and writes the draft, line, timesheet and audit. Finance owns issue.ts and usage-validation.ts under apps/api/src/modules/finance. Issue is a separate owner decision after completion commits.

## Member 2 · Completion contract

Keep the existing `POST /api/v1/jobs/:id/complete` endpoint and `execute` flow. The caller locks and authorizes the job, checks the farmer acknowledgement, reads the booking snapshot and generates the shared `CompletedJob`. The inspected implementation calls `transition(..., "COMPLETED")`, `ports.completeBooking(..., tx)` and `ports.verifiedUsage.record(dto, tx)` in that order. Only then does it persist `completedAt`, the usage totals, `verifiedUsage` and `usageRecordedAt`.

Finance requires completed and released work, checks the confirmation, assignment, recorded usage, elapsed work less downtime, approved deductions, fuel, meter, timesheet and price before issue. A later meter can legitimately be higher. Core checks the start reading at job start. A previous meter cannot be reconstructed at issue. The core receiver skips zero quantities and can substitute billable hours on missing operator time. The current jobs caller supplies actual time. Member 1 should reject missing time and guard concurrent meter changes at completion.

A draft may contain several distinct lines. Core generates one per job. The owner issues once with the captured tax rate and configured finance.invoiceDueDays (default 14). The invoice total rounds once after tax with Decimal. Only posted allocations count. Voids preserve history.

## Browser and REST interface

Owners use `/finance`, `/finance/invoices` and `/finance/invoices/:id`. The existing farmer portal uses `/farmer/invoices`. The API keeps the shared Row fields and JSON envelope. All monetary responses use decimal strings.

| Endpoint | Access and behavior |
| --- | --- |
| GET `/api/v1/invoices` | Owner or linked farmer. Standard page, limit, q, status, sort and order. Search by invoice number or farmer. Optional from and to are inclusive IST issue dates in YYYY-MM-DD. Optional overdue=true restricts the list to outstanding late invoices. |
| GET `/api/v1/invoices/summary` | Same scope and filters across all pages. Returns invoiced, collected, outstanding and overdue. |
| GET `/api/v1/invoices/:id` | Returns scoped farmer, dates, line items, job and equipment references, tax and balance. Inaccessible records return 404. |
| POST `/api/v1/invoices/:id/issue` | Owner only. Empty JSON object. Reject inconsistent evidence. |
| POST `/api/v1/invoices/:id/void` | Owner only. JSON body contains reason of 5–300 characters. Allocated bills return 409. Repeating a successful void adds no audit record. |
| POST `/api/v1/jobs/:id/complete` | Existing Member 2 authorization and transaction. Requires both live ports. |

There is no browser endpoint for direct usage submission. The reserved invoice creation command remains unimplemented. Farmer queries always join to their account, exclude DRAFT and VOID, and reject caller-supplied farmer IDs. Other roles receive 403 on financial resources.

## Setup and demonstration

Use the [root setup instructions](../README.md) with Node 24, dependencies installed and a dedicated disposable PostgreSQL database with btree_gist. Check that DATABASE_URL targets that local database and the existing development-only demo opt-in is enabled. Never use production data. From the repository root in PowerShell run the following.

```powershell
npm run db:generate
npm run db:migrate
npm run db:seed
npm run lint
npm run typecheck
$env:RUN_DB_TESTS = "true"
npm run test
npm run build
npm run dev
```

1. Open [Finance](http://localhost:5173/finance) as the seeded owner. In an unchanged demo, two historical invoices total ₹6,000.00. Posted allocations contribute ₹1,200.00 and the outstanding balance is ₹4,800.00. Overdue counts depend on the current time.
2. Search for DEMO-001, apply the Partially paid filter and set the issue date range to July 2026. Open the bill and verify the job, tractor, three hours at ₹1,000.00 and the remaining ₹1,800.00. Print to A4 or save a PDF. Check the same bill on a mobile viewport.
3. Open DEMO-002. The owner can inspect the void confirmation and cancel it without changing data. Sign in as farmer1 and inspect My Bills. The other farmer's invoice is absent. A dispatcher cannot open the finance workspace.
4. Demonstrate verified issuance safely with the following targeted test. It checks the unbound response, deliberately rolls back the final write and runs the real HTTP completion with the receiver. Temporary job, invoice and timesheet records are cleaned up by the suite.

```powershell
$env:RUN_DB_TESTS = "true"
npm run test -- apps/api/src/modules/finance/verified-usage.integration.test.ts
```

Complete a newly confirmed job, open the draft, then select Issue invoice. Repeating completion leaves one charge.
