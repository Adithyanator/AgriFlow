# Member 3 demo

## 30 seconds

I built the business workflows around Dharti's field jobs. My part starts with fleet records and turns confirmed work into invoices, payment history and operator hours. I also handle repairs, spare parts and handheld rentals. I can trace a balance to the job and show how the database prevents a duplicate receipt.

## Two minutes

Start at /fleet. Show an asset, its current meter, service threshold and separate booking availability. Open /finance/invoices and explain how Jobs calls the core adapter with one Prisma transaction. The draft holds the agreed rate. Owner issue rechecks evidence before payment. Visit /finance/payments and show how one payment links to multiple bills. Explain the advisory lock, sorted invoice locks and unique references. Finish at /reports/machines with the same period selected in /dashboard. Show the cost categories and calendar-hour denominator.

## Five minutes

Use a disposable seeded database and the root README. Run npm run dev. Sign in at localhost:5173/login using owner@demo.test and the configured demo password. All example records below are fictional. Rehearse with unused references.

1. Minute one. Select Kharif 2026 on /dashboard or set July 1 through 31, 2026. Open /finance/invoices and search DEMO-001. On a fresh seed the bill is ₹3,000 with ₹1,200 allocated. Show the printed balance of ₹1,800. For a new confirmed field job use the assigned operator's Complete action, then open the resulting draft as owner and select Issue invoice. Expect one InvoiceLine, one OperatorTimesheet and one absolute meter update.
2. Minute two. At /finance/payments select the bill's farmer, allocate ₹500 against DEMO-001, enter ₹500 as receipt total and choose Cash. Record once. Show receipt history, open View receipt, print, and refresh. Expect one posted Payment, one allocation and ₹1,300 remaining. At /finance/khata select the same farmer and set a future harvest due date. Show the statement. A reminder requires a linked portal user.
3. Minute three. On /breakdowns report a fault against a disposable machine. At /maintenance assign a mechanic. Sign in as that mechanic, start the task, then use /inventory to consume three compatible filters from ten received by the owner. Submit repair notes. As owner inspect, record labour and use Fleet's return action only when safe. Expect an unavailable asset during repair, a signed movement of −3 and seven left. For time pressure use the automated stock integration test as evidence and show an already prepared assignment.
4. Minute four. At /tools/checkout select an available tag, enter ₹300/day and ₹50 late fee, collect the configured deposit and record the condition. For a retrospective demo choose checkout 25 hours ago and due one hour ago. At /tools/returns choose damaged, enter ₹250 damage and ₹750 refund on a ₹1,000 deposit. The separate charge is ₹650. Inspect /finance/deposits and the tool in repair.
5. Minute five. At /payroll show verified hours and approve only a reviewed non-overlapping period. Legacy sheets missing verification cannot be approved. At /subsidies enter a fictional ₹2,500,000 harvester at 40% to show ₹1,000,000 expected. Add a loan and schedule an installment from agreed terms. Export /reports/villages and show /reports/utilization. Explain approximate downtime.

## Inspection rounds

1. Product. Demonstrate one receipt and refresh it. Try an overpayment and confirm the balance is unchanged.
2. Code. Open finance.service.ts, repairs.ts and stock.ts. Point out authorization, lock ordering, rollback, immutable movement history and separate return verification.
3. Reliability. Show the duplicate submission tests in payments.integration.test.ts, stock.integration.test.ts and rentals.integration.test.ts. Show farmer isolation and report access tests. Distinguish API evidence from browser refresh checks.

The full five-minute sequence is a rehearsal script. No payment gateway, message delivery outside the app, subsidy submission to government, automated bank transfer or digital signature is provided. Review assumptions in MEMBER_3_FINAL.md.
