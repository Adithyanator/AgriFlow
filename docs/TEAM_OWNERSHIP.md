# Team ownership

Each member maintains the corresponding apps/web/src/features and apps/api/src/modules directories end to end. One release, one database and one migration sequence.

| Member                            | Branch                      | Feature directories                                                                               | Task sheet                 |
| --------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------- |
| 1 · Core Engine and Architecture  | feature/core-scheduling     | auth, users, bookings, scheduling, weather, notifications, settings                               | [Tasks](MEMBER_1_TASKS.md) |
| 2 · Farmer and Field Operations   | feature/field-operations    | requests, farmers, fields, groups, jobs, fuel, farmer-portal                                      | [Tasks](MEMBER_2_TASKS.md) |
| 3 · Assets, Finance and Analytics | feature/business-management | dashboard, fleet, maintenance, breakdowns, inventory, tools, finance, payroll, subsidies, reports | [Tasks](MEMBER_3_TASKS.md) |

Member 1 coordinates root and workspace configuration, Prisma schema, migrations, contracts, permission definitions, app router, layouts, shared UI, global tokens and infrastructure. Members 2 and 3 propose shared changes by commit or pull request and coordinate before editing. Ownership of a related entity means responsibility for domain behaviour. Schema changes always go through Member 1.

```mermaid
flowchart LR
M2[2 · Farmers] -->|BookingInput| M1[1 · Scheduling]
M1 -->|AllocationInput| J[2 · Jobs]
J -->|CompletedJob| M3[3 · Finance and fleet]
M3 -->|Unavailable| M1
M3 -->|Scoped bills and payments| M2
```

| From → to | Port                            | DTO             | Required fields unless marked ?                                                                                                                                         | Receiving responsibility                                                                                |
| --------- | ------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 2 → 1     | BookingIntake.create            | BookingInput    | farmerId, fieldId, groupId?, serviceId, requestedDate, estimatedArea, estimatedDuration                                                                                 | Resolve farmer from field, check membership, snapshot rate and preserve request time. Return bookingId. |
| 1 → 2     | JobAssignment.assign            | AllocationInput | bookingId, equipmentId, attachmentId?, operatorId, scheduledStart, scheduledEnd                                                                                         | Look up the active allocation in the same transaction. Create one job and return jobId.                 |
| 2 → 3     | VerifiedUsage.record            | CompletedJob    | jobId, bookingId, farmerId, equipmentId, operatorId, actualArea, startMeter, endMeter, nonBillableHours, billableHours, fuelCost, farmerConfirmation, appliedRentalRate | Recheck ownership and confirmation. Write job charges, service and timesheet inputs exactly once.       |
| 3 → 1     | AllocationDisruption.invalidate | Unavailable     | equipmentId, unavailableFrom, expectedAvailableAt?, reason, breakdownId XOR maintenanceId                                                                               | Include affected attachments. Release allocations, mark rescheduling, audit and return bookingIds.      |
