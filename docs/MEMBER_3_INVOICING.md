# Member 3 · P0.3 verified usage and invoices

**Integration status.** The receiver, invoice queries and screens are implemented. The PostgreSQL test drives Member 2's real HTTP completion route with the real receiver and a test-only booking adapter. The production startup ports remain unbound. Live completion still returns 501 until Member 1 connects both services.

The work is based on `origin/main` at `612b3f0` and reviewed against `origin/feature/field-operations` at `3fb5755`. Both have the same job execution code. No teammate branch merge, shared contract change, schema change, migration, dependency or startup edit is needed for this patch.

## Architecture and file map

The modular monolith keeps one database and one transaction for completion. The member-owned modules communicate through typed ports. The browser reads invoice projections and never posts measured usage or monetary totals to Finance.

| Folder | Files and responsibility |
| --- | --- |
| `apps/api/src/modules/finance/` | `verified-usage.ts` implements the port and batch issuance. `usage-validation.ts` verifies the stored evidence. `invoice-math.ts` handles price arithmetic and policy. |
| Same folder | `finance.routes.ts`, `finance.controller.ts`, `finance.validation.ts`, `finance.service.ts` and `invoice-reads.ts` handle authorization, scoped projections and audited voids. |
| Same folder | `invoice-math.test.ts` and `verified-usage.integration.test.ts` cover arithmetic and database workflows. |
| `apps/api/src/modules/fleet/` | `fleet.usage.ts` locks machines and applies absolute meter readings. Existing Fleet edit, retirement and maintenance logic stays intact. |
| `apps/web/src/features/finance/` | `pages.tsx`, `routes.tsx`, `api.ts`, `types.ts`, `InvoiceList.tsx`, `InvoiceDetails.tsx`, `invoice-display.tsx` and `invoice-print.css` implement financial reads, filters, printable bills and the void dialog. |
| `docs/` | This guide and the [technical interview walkthrough](MEMBER_3_P03_INTERVIEW.md). |

## Member 1 · Startup integration

In the Member 1 startup module in `apps/api/src/`, bind the following once before accepting requests. The executable import paths use the same ESM convention as the rest of the API.

```ts
import { ports } from "./modules/jobs/execution.js";
import { verifiedUsage } from "./modules/finance/verified-usage.js";

ports.verifiedUsage = verifiedUsage;
```

Also bind `ports.completeBooking` to a real Member 1 implementation with the signature `(bookingId: string, actor: Account, tx: Prisma.TransactionClient) => Promise<void>`. The existing `BookingCompletion.complete` interface takes an actor ID instead. When an implementation of that interface exists, the bridging assignment is as follows, with `bookingCompletion` supplied by Member 1.

```ts
ports.completeBooking = (bookingId, actor, tx) =>
  bookingCompletion.complete(bookingId, actor.id, tx);
```

The existing `handleJobCompletedRelease` function in scheduling starts a separate database transaction. Extract a transaction-accepting operation there before binding it. The adapter must identify the correct allocation in the caller's transaction, release resources according to scheduling rules and complete the booking. Propagate failures. Never bind the test implementation or use an internal HTTP call.

For a serialization failure or deadlock retry the **whole completion transaction** from the outside with a bounded retry policy. The receiver maps transient lock errors to HTTP 409 with code `RETRY_TRANSACTION`. A failure at transaction commit may instead surface as Prisma `P2034`. Do not automatically retry an evidence mismatch or a missing rate. Member 2 owns the current outer transaction. The receiver cannot replace its snapshot.

## Member 2 · Completion contract

Keep the existing `POST /api/v1/jobs/:id/complete` endpoint and `execute` flow. The caller locks and authorizes the job, checks the farmer acknowledgement, reads the booking snapshot and generates the shared `CompletedJob`. The inspected implementation calls `transition(..., "COMPLETED")`, `ports.completeBooking(..., tx)` and `ports.verifiedUsage.record(dto, tx)` in that order. Only then does it persist `completedAt`, the usage totals, `verifiedUsage` and `usageRecordedAt`.

The receiver also accepts the confirmed AWAITING_CONFIRMATION stage with an authorized status-history event. It accepts an ACTIVE allocation or a RELEASED allocation after booking completion. The booking must be SCHEDULED, IN_PROGRESS or COMPLETED. It rejects unresolved job breakdowns, mismatched assignments and missing farmer evidence. The persisted operator assignment points to the operator's user ID, which is checked against the transition actor unless an owner performed the transition.

Pass the assigned job's actual meter, acreage, approved adjustments, rate, operator time, fuel evidence, timestamps and identifiers. A missing optional operator time is derived from persisted start and finish timestamps and all closed, non-overlapping downtime records. Missing timestamps, unfinished intervals or invalid deductions block processing. Operator hours, billable hours and the physical meter remain separate.

The port returns `Promise<void>`. It writes a timesheet but never creates payroll or a payment. Member 2 retains ownership of completion markers, job status and follow-up actions. Do not call the owner's manual meter endpoint as part of completion.

## Charges, history and retry behavior

- The booking's `appliedRentalRate` is the historical price, including an agreed group price when stored there. A missing price fails. There is no lookup of the current machine or group price. The schema stores the service unit on RentalService. Preserve the service unit between booking and completion. New invoice lines record it in the description suffix and the usage audit. Legacy lines without a suffix use the linked service for their display unit.
- HOUR uses end meter minus start meter minus approved non-billable engine hours. ACRE uses actual acreage. Operator time uses elapsed work minus all recorded downtime. The Fleet update writes the absolute end meter only after confirming the machine is powered, available for usage recording and its locked meter does not exceed the start reading.
- Automatic delivery uses one ISSUED invoice per verified job. For a coordinated first delivery of multiple jobs, call `recordVerifiedBatch(inputs, tx)` from the same module. It takes up to 30 distinct jobs for a single farmer and returns their invoice UUID. This internal batch option requires an upstream caller that submits the jobs together. It never appends to an already issued invoice.
- Each invoice has a unique human-facing number and a deterministic internal issue key based on the sorted job UUIDs. Job rows and then machine rows are locked in UUID order. An existing matching line, timesheet, issue key and canonical audit payload are recognized before any meter check. A conflicting replay, partial history or attempt to rebill a voided job under a different key fails. The unique constraints on Invoice.issueKey, Invoice.number, InvoiceLine.jobId and OperatorTimesheet.jobId protect concurrent writers.
- The database requires positive line quantities. A zero-hour HOUR job fails explicitly and rolls back until the team agrees a no-charge policy. Zero prices with positive quantities are supported.
- The development assumptions are `tax.machineHirePercent` from SystemSetting with a 0% fallback, and `finance.invoiceDueDays` with a 14-day fallback from issue time. The tax setting accepts 0–100 with up to four decimal places. Due days accept 0–3650 whole days. Invalid settings fail issuance. These assumptions are configurable and require business review before deployment.
- A 50-digit Prisma Decimal context multiplies quantity by the line's stored unit price. The invoice uses the existing dashboard convention of summing exact line products and rounding gross once after tax. Displayed tax is gross less the rounded subtotal. A line-rounding adjustment reconciles individually displayed line amounts when necessary.
- Only POSTED allocations from the same farmer count as collected. Outstanding is gross less collected. An invoice is overdue when its due timestamp is past and a positive balance remains. Draft and void invoices do not contribute to summary amounts. An owner can void an unallocated draft or issued invoice with a reason. The bill, job links and usage history remain in place. Payment-driven PARTIALLY_PAID and PAID states are read from the database. This phase adds no payment transitions.
- Normal pagination uses database count, skip and take. The summary and overdue-only filter calculate balances across matching invoices in memory after scoped reads. A future reporting query can aggregate them in PostgreSQL if volume warrants it.

## Browser and REST interface

Owners use `/finance`, `/finance/invoices` and `/finance/invoices/:id`. The existing farmer portal uses `/farmer/invoices`. The API keeps the shared Row fields and JSON envelope. All monetary responses use decimal strings.

| Endpoint | Access and behavior |
| --- | --- |
| GET `/api/v1/invoices` | Owner or linked farmer. Standard page, limit, q, status, sort and order. Search by invoice number or farmer. Optional from and to are inclusive IST issue dates in YYYY-MM-DD. Optional overdue=true restricts the list to outstanding late invoices. |
| GET `/api/v1/invoices/summary` | Same scope and filters across all pages. Returns invoiced, collected, outstanding and overdue. |
| GET `/api/v1/invoices/:id` | Returns scoped farmer, dates, line items, job and equipment references, tax and balance. Inaccessible records return 404. |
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
4. Demonstrate automatic issuance safely with the following targeted test. It checks the unbound response, deliberately rolls back the final write and runs the real HTTP completion with the receiver. Temporary job, invoice and timesheet records are cleaned up by the suite.

```powershell
$env:RUN_DB_TESTS = "true"
npm run test -- apps/api/src/modules/finance/verified-usage.integration.test.ts
```

After both real startup bindings land, complete a newly assigned, finished, farmer-confirmed job using the normal operator flow. Verify one new invoice, one timesheet and the final machine meter. Repeating completion should leave the counts unchanged. This last live test is pending.
