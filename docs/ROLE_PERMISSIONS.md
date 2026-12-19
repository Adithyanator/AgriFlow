# Authorization and states

```mermaid
flowchart LR
 SignIn --> Role
 Role --> OWNER --> Dashboard
 Role --> DISPATCHER --> Requests
 Role --> OPERATOR --> AssignedJobs
 Role --> MECHANIC --> AssignedRepairs
 Role --> FARMER --> PersonalKhata
 Role --> Profile
 Role --> PersonalNotifications
```

The owner has business-wide access through office views. Personal workspaces belong to the corresponding role. Dispatchers coordinate intake, farmers, scheduling, availability and rentals. Operators only receive their assigned jobs, fuel records and own breakdown reports. Mechanics see assigned tasks and related breakdowns plus fleet service history and stock. Farmer reads follow the linked account. No caller-supplied account identifier changes that scope.

[Screen permissions](PAGE_MAP.md) and [endpoint gates](API_CONTRACT.md) correspond to packages/shared/src/permissions. Shared constants live in packages/shared/src/constants. Use the transitions below when implementing services. They are planned rules. Route authorization alone never grants transition authority.

| Record      | Allowed transitions                                                               | Actor                                                                                                 |
| ----------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Booking     | REQUESTED → QUEUED → SCHEDULED                                                    | Owner or dispatcher                                                                                   |
| Booking     | SCHEDULED → IN_PROGRESS → COMPLETED                                               | Assigned operator via verified job service or owner                                                   |
| Booking     | QUEUED or SCHEDULED → RESCHEDULE_REQUIRED → QUEUED                                | Owner or dispatcher, disruption service under authorized actor                                        |
| Booking     | REQUESTED, QUEUED, RESCHEDULE_REQUIRED or SCHEDULED → CANCELLED                   | Owner or dispatcher with reason                                                                       |
| Job         | ASSIGNED → IN_PROGRESS ↔ PAUSED, IN_PROGRESS → AWAITING_CONFIRMATION → COMPLETED  | Assigned operator or owner, confirmation required                                                     |
| Equipment   | AVAILABLE → RESERVED → IN_USE → AVAILABLE, RESERVED → AVAILABLE                   | Scheduler and job service under owner, dispatcher or assigned operator                                |
| Equipment   | AVAILABLE, IN_USE or RESERVED → MAINTENANCE or BREAKDOWN → AVAILABLE              | Owner or assigned repair service after verification. Operator reports faults, dispatcher coordinates. |
| Equipment   | AVAILABLE or MAINTENANCE → RETIRED                                                | Owner                                                                                                 |
| Tool rental | ACTIVE → OVERDUE, ACTIVE or OVERDUE → RETURNED → SETTLED                          | Owner or dispatcher handles return, owner approves settlement                                         |
| Invoice     | DRAFT → ISSUED → PARTIALLY_PAID → PAID or ISSUED → PAID                           | Owner                                                                                                 |
| Invoice     | DRAFT or unpaid ISSUED → VOID                                                     | Owner with reason                                                                                     |
| Breakdown   | REPORTED → ASSIGNED → IN_REPAIR → RESOLVED                                        | Operator or owner reports, owner assigns, assigned mechanic repairs and owner verifies                |
| Subsidy     | DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → RECEIVED or UNDER_REVIEW → REJECTED | Owner                                                                                                 |

Reject other transitions. A later partial receipt may keep PARTIALLY_PAID. Require idempotency and an audit entry even when status stays unchanged.
