# Member 3 interview walkthrough

Start with the sequence diagram in MEMBER_3_FINAL.md. Trace Jobs execute through completeBooking and verifiedUsageAdapter, then follow issueInvoice and recordPayment. The API's authorize middleware checks resource access, Zod checks payloads and Prisma scopes records. A thrown exception aborts the transaction. Completion retries must restart the outer transaction on serialization failure. Invoice issue and payment occur later in independent transactions.

In the browser, Settlement uses useState for the farmer, allocation fields and retry fingerprint. useQuery loads farmer choices and ledger data. useMutation posts through the shared cookie client. Workspace and Action provide repeated form and refresh behavior. Inspect the network response and then the related rows. A React route alone provides no ownership guarantee.

## Interview questions

1. **Why a modular monolith?** Jobs, allocation release and billing can share one PostgreSQL transaction.
2. **What starts the workflow?** Member 2 authorizes the assigned operator or owner and checks farmer confirmation.
3. **Who binds the ports?** Member 1 calls bindApplicationPorts at startup.
4. **Why pass tx?** A global client could commit an invoice outside the failing job transaction.
5. **What does atomicity mean here?** Meter, line and timesheet writes roll back together on completion failure.
6. **What enforces consistency?** Foreign keys, unique constraints, checks and service validation protect business invariants.
7. **How is isolation used?** Completion uses Serializable. Payments use ReadCommitted and explicit locks.
8. **What provides durability?** PostgreSQL persists committed changes using its configured write-ahead log.
9. **Why a draft?** The owner reviews persisted work before a receivable opens.
10. **What does issueInvoice lock?** The invoice row, before reading lines and completion evidence.
11. **What does verifyUsage compare?** Identifiers, approvals, actual area, elapsed work, meters, fuel and agreed pricing.
12. **Why keep the agreed rate?** Editing today's equipment price must preserve old invoices.
13. **What if the service unit changes?** The core line may rely on the current service. Request an immutable unit snapshot.
14. **Why separate meter and billing?** Approved idling can consume engine life without creating a charge.
15. **Can operator hours differ?** Yes. Jobs subtracts actual stopped time from elapsed time.
16. **What prevents rebilling?** InvoiceLine.jobId and Invoice.issueKey are unique.
17. **How does invoiceTotals round?** It sums exact line products and rounds gross after tax to paise.
18. **Why Decimal?** Decimal arithmetic accurately represents base-ten prices.
19. **What does a void do?** It retains history and removes eligible unallocated bills from dues.
20. **How does recordPayment serialize retries?** It locks the receipt key before looking for prior allocations.
21. **How does a changed retry fail?** The service compares farmer, amount, method, reference, supplied time and allocations.
22. **Why sort locks?** Competing multibill payments acquire invoice rows in a consistent order.
23. **What stops overpayment?** Each locked invoice balance is recalculated before insertion.
24. **How are UPI duplicates handled?** Reference locking and database uniqueness protect external transfer IDs.
25. **What is an allocation?** A positive amount joining one payment and invoice with a unique pair.
26. **How does credit close?** Full settlement updates linked CreditArrangement rows in the transaction.
27. **How is farmer access enforced?** Invoice queries scope through farmer.userId and hide draft and void bills.
28. **Why guard the UI too?** Route guards prevent misleading actions while Express enforces authorization.
29. **What does useQuery do?** It caches scoped API responses and exposes pending, error and refetch states.
30. **What does useMutation do?** It submits actions and invalidates affected reads after success.
31. **Why Zod?** Strict command schemas reject invalid fields before transaction writes.
32. **How does a breakdown affect scheduling?** The core invalidation adapter finds primary and attachment allocations.
33. **Why a separate inspection?** Mechanic completion leaves the cause open until owner verification.
34. **Who may consume stock?** The assigned mechanic or owner on an in-progress compatible repair.
35. **How is quantity derived?** Signed StockMovement quantities sum to available inventory.
36. **What prevents stock races?** The service locks the part and task before checking balance and state.
37. **How is stock valued?** The latest receipt cost is copied to consumption. This is a simplifying assumption.
38. **Why separate deposits?** A refundable liability is excluded from earned rent.
39. **What prevents double checkout?** Conditional AVAILABLE update and a unique index on open rentals.
40. **How is damage settled?** The positive deposit difference becomes a refund and excess damage becomes a separate due.
41. **What protects refunds?** A rental lock and unique Refund.depositId.
42. **How are wages approved?** Verified unassigned sheets in the chosen period are linked to a wage snapshot.
43. **What prevents overlapping payroll?** An operator advisory lock and period overlap check supplement the unique period key.
44. **How are subsidies represented?** Expected value lives on the claim. Stage evidence and actual amounts live in audit history.
45. **Why explicit installments?** Principal alone cannot determine an agreed EMI schedule.
46. **How does overview avoid join inflation?** It aggregates invoice lines and receipts separately in a repeatable snapshot.
47. **Which indexes help?** Foreign keys, invoice status and issue dates, payment dates and unique job references.
48. **What is the reporting tradeoff?** In-memory aggregation simplifies the demo but grows with history. Move larger datasets to grouped SQL.
49. **How does CSV escaping work?** It quotes fields, doubles embedded quotes and prefixes suspicious formula starters.
50. **Why normalize EquipmentProfile?** Fleet settings lack relational fields and foreign keys. A unique equipmentId relation would allow indexed validation and joins.

## Ten live changes

1. Add a 90-day period shortcut to dashboard/pages.tsx.
2. Show receipt method in the dashboard recent list.
3. Add a filter for low-stock parts with zero units.
4. Add a test for a one-minute late rental.
5. Add a negative test for altered payment references.
6. Show outstanding wage totals by operator using Decimal.
7. Add a claim history filter for rejected applications.
8. Add a 14-day EMI alert option.
9. Add CSV tests for leading tabs and quoted names.
10. Replace the fixed report page size with a validated selector.
