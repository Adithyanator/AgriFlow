# P0.3 technical interview walkthrough

## A 30-second explanation

“When an operator completes a farmer-confirmed job, we verify the persisted job evidence and write one usage charge, one operator timesheet and the machine’s final meter in the same PostgreSQL transaction. A repeated delivery checks the previous charge before touching the meter. We tested the real job route with the real billing receiver and a test booking adapter. Member 1 still needs to wire both startup ports for the live flow.”

The [integration guide](MEMBER_3_INVOICING.md) has the binding code, setup and demo steps. The diagram shows the successful exchange exercised by the integration test. The booking participant in that test is a transaction-compatible adapter.

## Complete execution flow

```mermaid
sequenceDiagram
    autonumber
    actor Operator
    participant Jobs as Member 2 job execution
    participant Booking as Member 1 booking port
    participant Finance as VerifiedUsage
    participant Fleet as Fleet meters
    participant DB as PostgreSQL
    Operator->>Jobs: POST /jobs/:id/complete
    Jobs->>DB: Start serializable transaction and lock assigned job
    Jobs->>DB: Check evidence and farmer confirmation
    alt Required ports missing
        Jobs-->>Operator: 501 and no completion
    else Both ports bound
        Jobs->>DB: Record COMPLETED transition and actor
        Jobs->>Booking: completeBooking(bookingId, actor, tx)
        Booking->>DB: Complete booking using tx
        Jobs->>Finance: record(dto, tx)
        Finance->>DB: Lock job IDs and load allocation, evidence and existing records
        Finance->>Finance: Verify identities, measurements, price and operator time
        alt Matching prior issue
            Finance-->>Jobs: Return without new writes
        else First valid delivery
            Finance->>Fleet: applyVerifiedMeters(tx, charges)
            Fleet->>DB: Lock machine IDs and write absolute ending meters
            Finance->>DB: Create invoice and job lines
            Finance->>DB: Insert timesheets and audit records
            Finance-->>Jobs: Return successfully
        end
        Jobs->>DB: Persist usage totals, verifiedUsage and usageRecordedAt
        Jobs->>DB: Apply follow-up, audit and commit
        Jobs-->>Operator: Completed
    end
    Note over Jobs,DB: A thrown error before commit rolls back the entire transaction
```

A retry through the current job route normally returns immediately if the job is already COMPLETED. The receiver still defends itself against direct duplicate deliveries. Its retry path matters whenever the caller reaches the port again.

## Walk through the code

| Step | Actual function | What to explain |
| --- | --- | --- |
| 1 | [execute](../apps/api/src/modules/jobs/execution.ts) | Member 2 checks the authenticated owner or assigned operator. The transaction locks the job, verifies the farmer acknowledgement and constructs CompletedJob. The completion marker is written after the receiver. |
| 2 | [verifiedUsage.record and recordVerifiedBatch](../apps/api/src/modules/finance/verified-usage.ts) | The existing Promise<void> port delegates to the same code as grouped billing. The wrapper classifies retryable PostgreSQL lock failures. It has no global database client. |
| 3 | [issueVerifiedBatch](../apps/api/src/modules/finance/verified-usage.ts) | Parse with the shared validator, reject duplicate IDs and mixed farmers, lock jobs in sorted order, load their relations and build validated charges. |
| 4 | [verifyIdentity, measuredTime and verifyUsage](../apps/api/src/modules/finance/usage-validation.ts) | Recheck authorization evidence, allocation, farmer acknowledgement, timestamps, downtime approvals, fuel, acreage, meters, operator time and booking price. Reuse Member 2’s [usage calculation](../apps/api/src/modules/jobs/calculations.ts). |
| 5 | [priorIssue](../apps/api/src/modules/finance/verified-usage.ts) | Compare existing invoice ownership, key, quantities, rate, timesheet and normalized audit evidence. An exact replay returns the original ID before any stale-meter check. An inconsistent partial record is a conflict. |
| 6 | [billingPolicy and invoiceTotals](../apps/api/src/modules/finance/invoice-math.ts) | Read validated tax and due-day settings. Use a high-precision Prisma Decimal context and the dashboard's invoice-level rounding convention. |
| 7 | [applyVerifiedMeters](../apps/api/src/modules/fleet/fleet.usage.ts) | Lock machines in stable order. Process a machine’s readings chronologically. Require known ≤ start ≤ end and issue one parameterized batch update of final values. Existing service indicators read the new meter. |
| 8 | [issueVerifiedBatch](../apps/api/src/modules/finance/verified-usage.ts) | Create the invoice with nested lines, insert timesheets and audit entries, then return control to Jobs. Only Jobs can commit the complete workflow. |
| 9 | [listBills, invoiceSummary, billDetail and voidInvoice](../apps/api/src/modules/finance/invoice-reads.ts) | Reuse account scope, filter on the server, map Decimal results to strings and protect voids with an owner check, a row lock, an allocation check and an audit row. |
| 10 | [InvoiceList](../apps/web/src/features/finance/InvoiceList.tsx) and [InvoiceDetails](../apps/web/src/features/finance/InvoiceDetails.tsx) | React Query caches by actor and filters. The screens render the server’s amounts, display role-appropriate actions, and print a bill without workspace controls. |

## Database relationships and query choices

| Relationship | Why it matters |
| --- | --- |
| Job → ResourceAllocation → Booking → Field → Farmer → User | Resolves the billed farmer from the booked field and limits reads to the signed-in farmer. |
| ResourceAllocation → Equipment and Operator → User | Identifies the actual machine and the staff user assigned to that operator record. The operator ID differs from the user ID. |
| Booking → RentalService | Supplies HOUR or ACRE. Booking.appliedRentalRate supplies the agreed price. There is no separate historical booking-unit column. |
| Job → FarmerConfirmation, JobStatusHistory, JobDowntime and FuelLog | Supplies acknowledgement, actor, approved engine adjustments, operator time and fuel evidence. Fuel is verified separately from rental charges. |
| Farmer → Invoice → InvoiceLine → Job | An invoice can cover several jobs. InvoiceLine.jobId is unique, so the same job cannot be charged twice. |
| Job → OperatorTimesheet → Operator | The unique job ID prevents duplicate timesheets. Payroll remains separate. |
| Invoice → PaymentAllocation → Payment | Only posted amounts assigned to this invoice and farmer reduce its outstanding balance. |
| SystemSetting and AuditLog | Store policy settings and the evidence needed to investigate or recognize a replay. |

Inspect the following queries while explaining the implementation.

- `tx.$queryRaw` locks job UUIDs with `ORDER BY id FOR UPDATE`. PostgreSQL serializes competing writers on those rows. Stable ordering reduces deadlock risk for batches.
- `tx.job.findMany({ where: { id: { in: ids } }, include: source })` fetches the persisted relationships for the submitted jobs together. The shared transaction sees the status changes the caller has already made.
- A second parameterized lock query protects all affected machines. The Fleet helper updates each changed final reading through one `UPDATE ... FROM (VALUES ...)`. Prisma tagged templates bind the UUIDs and Decimal values as parameters.
- `tx.invoice.create` uses a nested relation write for the line items. `tx.operatorTimesheet.createMany` and `tx.auditLog.createMany` keep the related inserts together. No skip-duplicates flag hides conflicts.
- Invoice reads apply the role scope in the database query. Detail uses `findFirst` with the ID and scope together. List uses a repeatable-read snapshot so the page and total describe a consistent result.

## Explain one worked example

Use the fictional hourly fixture in [the PostgreSQL suite](../apps/api/src/modules/finance/verified-usage.integration.test.ts). All values below come from that fixture.

| Value | Result |
| --- | --- |
| Meter moves from 100 to 105 | 5 physical engine hours |
| Approved running-engine adjustment | 0.75 hour |
| Billable time | 5 − 0.75 = 4.25 hours |
| Six elapsed hours with two one-hour pauses | 4 operator hours |
| Agreed price of ₹850.25 per hour | 4.25 × ₹850.25 = ₹3,613.5625 |
| Gross at the demo tax setting of 0% | ₹3,613.56 |
| Meter persisted | 105 |
| Separate per-acre fixture at 2.125 acres | 2.125 × ₹850.25 = ₹1,806.78125, displayed as ₹1,806.78 |

The operator’s two pauses both reduce worked time. Only the approved 0.75 hour reduces the farmer's hourly charge. The physical engine meter still ends at 105. Rounding each printed line can differ from rounding the complete invoice. The invoice displays the difference as a line-rounding adjustment when needed.

## Failure scenarios to demonstrate

| Scenario | Expected behavior |
| --- | --- |
| Live booking or usage port missing | Jobs returns 501 before recording completion. |
| Wrong farmer, equipment, operator, booking or evidence | The receiver rejects the delivery. No billing writes survive. |
| Missing agreed price, unapproved deduction or zero hourly quantity | A conflict identifies the data or policy problem. No fabricated amount is substituted. |
| Retry after the machine advances to 130 | A matching prior charge returns successfully and the meter stays at 130. |
| Another job has already advanced the same machine | A new stale reading fails under the equipment lock. |
| Failure after meter, invoice, timesheet and audit writes | Throwing out of the caller transaction restores the preceding job, booking, meter and financial state. |
| Duplicate invoice issue key | PostgreSQL rejects the insert. The test proves the earlier meter update rolls back. |
| Concurrent serializable snapshot conflict | Retry the whole outer command when the failure is transient. A new snapshot can observe the winning delivery. |
| Foreign invoice ID or unauthorized role | Return 404 for an inaccessible farmer record and 403 for a disallowed role. |
| Void an allocated bill | Reject with 409. Repeating a valid void cannot create a second audit entry. |

## Fifteen likely interview questions

1. **Why use a modular monolith here?** Job completion, equipment, operator time and billing need one atomic database commit. Typed module boundaries let three developers work separately while PostgreSQL provides that atomicity.
2. **What does VerifiedUsage represent?** A server-side handoff from verified job execution to Finance. It accepts a shared CompletedJob and the caller’s Prisma TransactionClient, returning Promise<void>.
3. **Why revalidate a DTO already checked by Zod?** Zod verifies shape and basic ranges. Database reads establish that the farmer owns the booked field, the operator is assigned and the rate and measurements match actual evidence.
4. **Why avoid a new transaction inside the receiver?** A separate connection could miss uncommitted job changes, wait on the caller's locks or commit a bill even if the caller later rolls back.
5. **What gets written first during completion?** Jobs records the COMPLETED transition, calls booking completion, invokes Finance and only then persists the final totals and usageRecordedAt. The receiver must work before that marker exists.
6. **Why are there three time measurements?** Meter movement measures physical engine wear, billable hours measure chargeable use, and elapsed work less recorded pauses measures operator time.
7. **How does pricing survive a rate change?** Billing reads the booking's agreed rate. The issued line copies quantity, unit price and a unit label. The invoice stores its tax percentage. Subsequent machine pricing changes leave those values untouched.
8. **How do group rates work?** Member 1 resolves the rate during booking. Once that price is in appliedRentalRate, the same issuance path handles group and negotiated rates. Finance never recomputes group eligibility at completion.
9. **Why use Decimal instead of JavaScript number?** Decimal preserves base-ten values and explicit rounding. The 50-digit context accommodates a product of two 16-digit fields, aggregation and tax. Amounts cross the API as strings.
10. **How do you distinguish a retry from a collision?** A matching invoice key alone is insufficient. The line, farmer, operator time and canonical evidence must also agree. A mismatch aborts processing.
11. **Why check for a replay before comparing the meter?** The original job may be replayed days later after more work. Its end reading could be lower than the current meter even though the first delivery was valid.
12. **What if different jobs use the same equipment concurrently?** Job locks alone cannot protect a shared machine. The Fleet helper locks the equipment, checks known ≤ start ≤ end and writes an absolute meter. A stale competitor fails or must restart after serialization.
13. **How is a multi-job invoice protected?** The server accepts distinct job IDs for one farmer, sorts them into a deterministic issue key and creates all lines together. Unique job references prevent reuse across batches.
14. **How are outstanding balances and farmer privacy enforced?** The server first scopes bills by farmer user ID. It sums only posted allocations belonging to the invoice's farmer. Drafts and voids are excluded from farmer reads and summary balances.
15. **What would you show to prove this is safe to integrate?** Run the isolated HTTP completion, forced rollback, concurrency and farmer isolation tests. Show the printed invoice. Explain the two missing production port bindings, the unit-snapshot limitation and the zero-quantity constraint before claiming a live demonstration.

## Three small modifications to practise

1. **Change development payment terms.** In `billingPolicy`, change the fallback from 14 to 21 days. Write a test showing an explicit seven-day setting still wins and verify the invoice due date. Preserve the issue timestamp of old bills.
2. **Add a due-today indicator.** In `project`, compare the due date and current date in Asia/Kolkata for active invoices with a positive balance. Add the flag to the local Bill type and render it in BillStatus. Test the IST midnight boundary and a paid bill.
3. **Show the number of jobs per invoice.** Include jobId in the list line selection. Count distinct non-null job IDs in the server projection and display that count alongside the number in InvoiceList. Verify the two-job batch reports two and the farmer scope remains intact.

These are practice exercises. They have not been applied to the implementation.
