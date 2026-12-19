# Member 3 · Assets, Finance and Analytics

Start on `feature/business-management` after the [shared setup](../README.md). Work in apps/web/src/features/<module> and apps/api/src/modules/<module>. Propose shared edits to Member 1.

| Module      | Owned routes                                                                                             | Entities and dependencies                                                              | API                                     |
| ----------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------- |
| dashboard   | /dashboard                                                                                               | Invoice InvoiceLine Payment ResourceAllocation Equipment Booking MaintenanceRecord     | /dashboard                              |
| fleet       | /fleet, /fleet/:id                                                                                       | Equipment EquipmentType EquipmentCompatibility                                         | /equipment                              |
| maintenance | /maintenance, /mechanic, /mechanic/tasks/:id                                                             | MaintenanceRule MaintenanceRecord RepairTask                                           | /maintenance                            |
| breakdowns  | /breakdowns                                                                                              | Breakdown RepairTask                                                                   | /breakdowns                             |
| inventory   | /inventory                                                                                               | SparePart PartCompatibility StockMovement RepairPartUsage                              | /inventory                              |
| tools       | /tools, /tools/rentals, /tools/checkout, /tools/returns, /tools/overdue                                  | Tool ToolRental ToolConditionRecord DamageAssessment Deposit Refund                    | /tools, /tool-rentals                   |
| finance     | /finance, /finance/invoices, /finance/invoices/:id, /finance/payments, /finance/khata, /finance/deposits | Invoice InvoiceLine Payment PaymentAllocation CreditArrangement Expense Deposit Refund | /invoices, /payments, /khata, /deposits |
| payroll     | /payroll                                                                                                 | OperatorTimesheet PayrollRecord                                                        | /payroll                                |
| subsidies   | /subsidies                                                                                               | SubsidyClaim Loan LoanInstallment                                                      | /subsidies, /loans                      |
| reports     | /reports, /reports/machines, /reports/villages, /reports/utilization                                     | Expense Equipment Invoice InvoiceLine Job Village                                      | /reports                                |

## Implementation order

Review equipment/rates → report downtime to scheduling → process verified jobs once → allocate receipts → reconcile credit → add tools, maintenance and reports.

Consume CompletedJob from Member 2 and supply Unavailable to Member 1. Expose scoped financial reads to the portal.

| Port                            | DTO          | Receiver contract                                                                                  |
| ------------------------------- | ------------ | -------------------------------------------------------------------------------------------------- |
| VerifiedUsage.record            | CompletedJob | Recheck ownership and confirmation. Write job charges, service and timesheet inputs exactly once.  |
| AllocationDisruption.invalidate | Unavailable  | Include affected attachments. Release allocations, mark rescheduling, audit and return bookingIds. |

## Priorities and acceptance

### P0

- Reconcile revenue, collections, dues, active bookings, machine counts and service alerts to persisted records.
- Inspect registration, compatibility, rates, engine hours, availability, service history, revenue and costs.
- Bill confirmed usage once with multiple job lines and configurable tax assumption. Support partial payment and harvest due dates.
- Allocate cash and UPI by idempotency key with partial payments and receipt history.
- Show farmer-specific dues from posted allocations and track harvest credit with payment reminders.

### P1

- Flag service intervals, assign mechanics, consume parts and verify return to service.
- Record a fault, remove unsafe assets, assign repairs and invalidate all affected allocations.
- Add and consume compatible stock by SKU with minimum alerts and repair references.
- Identify each tagged sprayer or pump and show availability.
- Capture holder, conditions and due date. Prevent double checkout. Review overdue days, late fees, damage and deposit return.
- Hold the standard ₹1,000 separately, document deductions and issue one refund.

### P2

- Compute wage from approved hours and rate snapshots. Mark paid once.
- Track harvester claim amount, documents and progress at the configurable 40% scenario.
- Compute utilization, running costs, machine contribution and village balances with daily, weekly, seasonal and CSV options.
- Track loan principal and EMI due and paid dates.

One job produces one charge even on retry. Partial collection reduces dues. Deposits stay separate. A failed repair cannot release a machine. Cover successful, forbidden, duplicate and rollback cases. Run the four checks in the README. Mark the [matrix](REQUIREMENTS_MATRIX.md) only when behaviour is verified.
