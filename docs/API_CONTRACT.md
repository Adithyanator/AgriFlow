# REST and integration contracts

Use /api/v1 with same-origin credentials. The server returns JSON. UUID identifiers use canonical UUID strings. Timestamps accept ISO 8601 with offset and return UTC. Decimal DTO values use strings. HTTP error details are safe validation messages. Do not retry money mutations without the original idempotency key.

```json
{ "success": true, "data": {}, "meta": {} }
```

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check your input.",
    "details": []
  }
}
```

## Bootstrap and implemented mutations

| Method and path       | Body                                                                                                                                | Data                                         | Access                     | Owner |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | -------------------------- | ----- |
| GET /health           | none                                                                                                                                | status and database, 503 if unavailable      | Public                     | 1     |
| POST /auth/login      | email, password (8–72 characters, max 72 bytes)                                                                                     | Account and 8-hour HttpOnly cookie           | Public, rate limited       | 1     |
| GET /auth/me or /auth | none                                                                                                                                | Account with id, email, name, role           | Signed in                  | 1     |
| POST /auth/logout     | none                                                                                                                                | null, session revoked and cookie cleared     | Signed in                  | 1     |
| GET /farmer-portal    | none                                                                                                                                | linked farmer id, name, village.name         | FARMER self                | 2     |
| POST /requests        | JSON or multipart contactName, phone, source (CALL, MISSED_CALL, WHATSAPP_VOICE), optional notes, farmerId, audio (Ogg/WebM ≤5 MiB) | 201 with id and unsent Hindi acknowledgement | OWNER, DISPATCHER          | 2     |
| POST /jobs/:id/photos | multipart photo, JPEG/PNG ≤5 MiB                                                                                                    | 201 with id, rejects closed jobs             | OWNER or assigned OPERATOR | 2     |
| POST /weather         | villageId, measuredAt, millimeters (0–5000)                                                                                         | 201 with id                                  | OWNER, DISPATCHER          | 1     |

Use listSchema for GET collections. Send no body. Query keys are page (1), limit (20, max 100), q (100 chars), status (exact), sort (createdAt, title or status), order (desc or asc). Unknown keys fail validation. Lists return Row[] with meta.page, limit, total and statuses. GET /resource/:id returns a single scoped Row or 404. Row contains id, createdAt, title, status and values (string dictionary keyed by display column). See [Page map](PAGE_MAP.md) for columns. Dashboard returns one aggregate row. This display projection is for screens. Domain handoffs use the stricter schemas below.

## Resource registry

Each row registers GET collection and detail, POST collection and a reserved action path /:id/:action. Other writes are placeholders. The write column identifies the route gate, with finer action checks still required before implementation. Except for the explicit operations above, mutations accept no supported body yet and return 501 NOT_IMPLEMENTED for authorized roles. Reports reads also return 501. Other statuses include 400 invalid input, 401 missing session, 403 permission or origin, 404 missing or inaccessible record, 409 conflict, 413 oversized upload, 415 unsupported format, 429 throttled, 500 unexpected, 503 database unavailable.

| Path           | GET roles                                     | Write gate                                    | Module        | Member | Read scope                                     |
| -------------- | --------------------------------------------- | --------------------------------------------- | ------------- | ------ | ---------------------------------------------- |
| /users         | OWNER                                         | OWNER                                         | users         | 1      | Role-wide                                      |
| /bookings      | OWNER, DISPATCHER, FARMER                     | OWNER, DISPATCHER                             | bookings      | 1      | Farmer through account link, staff per role    |
| /queue         | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | bookings      | 1      | Role-wide                                      |
| /schedule      | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | scheduling    | 1      | Role-wide                                      |
| /operators     | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | scheduling    | 1      | Role-wide                                      |
| /weather       | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | weather       | 1      | Role-wide                                      |
| /notifications | OWNER, DISPATCHER, OPERATOR, MECHANIC, FARMER | OWNER, DISPATCHER, OPERATOR, MECHANIC, FARMER | notifications | 1      | Recipient only                                 |
| /settings      | OWNER                                         | OWNER                                         | settings      | 1      | Role-wide                                      |
| /requests      | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | requests      | 2      | Role-wide                                      |
| /farmers       | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | farmers       | 2      | Role-wide                                      |
| /fields        | OWNER, DISPATCHER, FARMER                     | OWNER, DISPATCHER                             | fields        | 2      | Farmer through account link, staff per role    |
| /groups        | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | groups        | 2      | Role-wide                                      |
| /jobs          | OWNER, DISPATCHER, OPERATOR                   | OWNER, OPERATOR                               | jobs          | 2      | Operator assignment, office per role           |
| /fuel          | OWNER, OPERATOR                               | OWNER, OPERATOR                               | fuel          | 2      | Operator assignment, office per role           |
| /khata         | FARMER, OWNER                                 | OWNER                                         | finance       | 3      | Farmer through account link, staff per role    |
| /invoices      | FARMER, OWNER                                 | OWNER                                         | finance       | 3      | Farmer through account link, staff per role    |
| /payments      | FARMER, OWNER                                 | OWNER                                         | finance       | 3      | Farmer through account link, staff per role    |
| /dashboard     | OWNER                                         | OWNER                                         | dashboard     | 3      | Role-wide                                      |
| /equipment     | OWNER, DISPATCHER, MECHANIC                   | OWNER                                         | fleet         | 3      | Role-wide                                      |
| /maintenance   | OWNER, MECHANIC                               | OWNER, MECHANIC                               | maintenance   | 3      | Repair tasks, mechanic by assignment           |
| /breakdowns    | OWNER, DISPATCHER, OPERATOR, MECHANIC         | OWNER, OPERATOR, MECHANIC                     | breakdowns    | 3      | Reporter or assigned mechanic, office sees all |
| /inventory     | OWNER, MECHANIC                               | OWNER, MECHANIC                               | inventory     | 3      | Role-wide                                      |
| /tools         | OWNER, DISPATCHER                             | OWNER                                         | tools         | 3      | Role-wide                                      |
| /tool-rentals  | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | tools         | 3      | Role-wide                                      |
| /deposits      | OWNER                                         | OWNER                                         | finance       | 3      | Role-wide                                      |
| /payroll       | OWNER                                         | OWNER                                         | payroll       | 3      | Role-wide                                      |
| /subsidies     | OWNER                                         | OWNER                                         | subsidies     | 3      | Role-wide                                      |
| /reports       | OWNER                                         | OWNER                                         | reports       | 3      | 501                                            |
| /villages      | OWNER, DISPATCHER                             | OWNER, DISPATCHER                             | farmers       | 2      | Role-wide                                      |
| /loans         | OWNER                                         | OWNER                                         | subsidies     | 3      | Role-wide                                      |

## Service boundaries

Types and validators live in packages/shared/src. Bind implementations to apps/api/src/lib/contracts.ts. Pass the current Prisma transaction client through each port. These are interfaces only. Revalidate membership, status, ownership, rates and arithmetic from locked records before committing. Never trust UI calculations.

| From → to | Port                            | DTO             | Required fields unless marked ?                                                                                                                                         | Receiving responsibility                                                                                |
| --------- | ------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 2 → 1     | BookingIntake.create            | BookingInput    | farmerId, fieldId, groupId?, serviceId, requestedDate, estimatedArea, estimatedDuration                                                                                 | Resolve farmer from field, check membership, snapshot rate and preserve request time. Return bookingId. |
| 1 → 2     | JobAssignment.assign            | AllocationInput | bookingId, equipmentId, attachmentId?, operatorId, scheduledStart, scheduledEnd                                                                                         | Look up the active allocation in the same transaction. Create one job and return jobId.                 |
| 2 → 3     | VerifiedUsage.record            | CompletedJob    | jobId, bookingId, farmerId, equipmentId, operatorId, actualArea, startMeter, endMeter, nonBillableHours, billableHours, fuelCost, farmerConfirmation, appliedRentalRate | Recheck ownership and confirmation. Write job charges, service and timesheet inputs exactly once.       |
| 3 → 1     | AllocationDisruption.invalidate | Unavailable     | equipmentId, unavailableFrom, expectedAvailableAt?, reason, breakdownId XOR maintenanceId                                                                               | Include affected attachments. Release allocations, mark rescheduling, audit and return bookingIds.      |

### Planned command inputs

| Proposed command              | Future validated input                                            | Future result                          | Member |
| ----------------------------- | ----------------------------------------------------------------- | -------------------------------------- | ------ |
| POST /bookings                | BookingInput plus optional enquiryId                              | bookingId                              | 1      |
| POST /schedule                | AllocationInput                                                   | allocationId and jobId                 | 1      |
| POST /queue/:id/override      | priority and nonblank reason                                      | audited QueueEntry                     | 1      |
| POST /jobs/:id/complete       | meter readings, area, downtime ids, photo id, confirmation        | CompletedJob after server verification | 2      |
| POST /breakdowns              | equipmentId, jobId?, reason, reportedAt                           | breakdownId and affected ids           | 3      |
| POST /invoices                | issueKey, farmerId, jobIds, dueAt                                 | invoiceId                              | 3      |
| POST /payments                | idempotencyKey, farmerId, amount, method, reference?, allocations | paymentId                              | 3      |
| POST /tool-rentals            | toolId, farmerId, dueAt, condition, deposit                       | rentalId                               | 3      |
| POST /tool-rentals/:id/return | returnedAt, condition, damage evidence                            | assessment and proposed refund         | 3      |
