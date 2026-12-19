# Member 3 delivery
| Phase | State | Evidence |
|---|---|---|
| P0.2 | Integrated | Fleet on main |
| P0.3 | Integrated | 136 passed, lint, types, build and desktop/mobile invoice checks passed. Reviewed 93f7630. Keep core binding and validate at issue per coordination. Original work preserved in 45d313e. |
| P0.4 | Integrated | Local verification after reconciliation included 158 PostgreSQL-enabled tests and refreshed desktop/mobile routes.  Cash/externally received UPI receipts, locked allocations, stable receipt UUIDs, idempotent retries, audit, scoped Khata, village totals, credit dates, in-app reminders and printable statements. 157 PostgreSQL-enabled tests passed; lint, typecheck and build passed. Chrome at 1440px and 390px verified payment submission with persisted allocations and payment/Khata/deposit screens without horizontal overflow or error alerts. Deposits show persisted liabilities/refunds; checkout, deductions and refund mutations remain P1.3. |
| P0.5 | Integrated | Dashboard overview and India date boundaries. 160 tests passed with PostgreSQL. Chrome refresh at 1440px and 390px. Period income and costs use issued subtotals, posted receipts, fuel and Expense. Live balances and fleet counts are separate. Monthly trends, payroll and parts attribution added in P2. Some links open general modules. |
| P1.1 | Integrated  | Owner fault reporting and service assignment, mechanic work, inspection and labour costs. Use Fleet after verification. Owner page refresh checks and input tests completed. PostgreSQL repair and inventory flow passed through owner inspection. |
| P1.2 | Integrated  | 163 tests passed. 10 minus 3 left 7 on concurrent retry. Latest receipt cost on consumption, one Expense per movement. Inventory refresh checked at desktop and mobile. |
| P1.3 | Integrated  | 166 tests with PostgreSQL. Owner records physical refund. Damage alone reduces the deposit. Started 24-hour blocks for rent and late charge, immediate invoice due date. Confirm these assumptions with the business. Tagged damaged tools stay in repair. |
| P2.1 | Tested | 169 tests. Payroll requires persisted verification and an agreed rate. Claim details and amounts use audit history. EMI history records actual payment marks. Chrome desktop and mobile refresh checked. PostgreSQL verifies approval, four working hours and duplicate payment rejection. Full payroll mutation browser check pending. |
| P2.2 | Tested | 172 tests including owner report reads, farmer denial, dashboard reconciliation and formula escaping. Chrome refresh on both widths. Chrome downloaded machines.csv and generated the receipt PDF. See MEMBER_3_FINAL.md for limitations. |

States used are Pending, In progress, Implemented, Tested, Integrated and Blocked. Integration requires remote verification.

## P0.4 evidence and boundaries

- Reconciled the local alternative with upstream 6da0192. Keep the upstream settlement service as the only payment writer. Added dated receipts and individual print views.
- Tests use a newly initialized isolated PostgreSQL cluster under `/tmp/agriflow-finance-test.q3oakD`, Unix socket port 55432, database `agriflow_finance_test`. The repository's default database was not used or reset.
- Posting uses `ReadCommitted`, transaction-level advisory locking for receipt keys, and invoice row locks acquired in sorted order. Existing unique constraints protect references and keys. Invoice totals reuse the existing rounding policy; settlement closes harvest credit. The earlier untested draft's serializable transaction description is superseded.
- New tests cover partial/full/multiple allocation, decimal rounding, invalid amounts, conflicting/identical retries, simultaneous duplicate retries, concurrent overpayment, rollback, authorization, farmer privacy, credit closure, and missing reminder recipients.
- UPI is an external receipt record. No gateway or SMS/WhatsApp delivery is claimed. Reminder duplicates are suppressed per invoice and Indian calendar day.
- Farmer selection returns at most 100 matches and prompts for a narrower search. Village totals include villages with posted bills. Financial amounts remain Decimal/string values in the API.
- Browser submission fixtures were removed after successful verification; the temporary isolated database remains available for subsequent phases.
