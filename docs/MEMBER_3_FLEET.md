# Fleet management · Member 3 · P0.2

## Architecture and ownership

The React screens at `/fleet` and `/fleet/:id` use the shared session, role gates, display components, query client and HTTP helper. Express authorizes every command, validates it with Zod and writes to the same PostgreSQL database as scheduling and jobs. Mutations run in serializable Prisma transactions with an audit entry. Changes to existing equipment lock its row and compare the submitted `updatedAt` with the persisted version. Reload on a 409 before submitting a fresh change. Removing a compatibility link in use is forbidden. Changing a link invalidates stale forms at either end.

| Folder | Contents |
| --- | --- |
| `apps/api/src/modules/fleet/` | Routes, controllers, validation, transactional service, database projection, profile storage, availability, maintenance calculations, seed and tests |
| `apps/web/src/features/fleet/` | Routes, list, details, forms, availability check, API calls, cache updates, local view types and validation tests |
| `docs/MEMBER_3_FLEET.md` | Setup, integration contract and verification |

No new packages, shared contracts, permissions, Prisma schema edits or Fleet migrations. Equipment, EquipmentType, EquipmentCompatibility, ResourceAllocation, RentalService, RentalRate, MaintenanceRule, MaintenanceRecord, Breakdown, RepairTask, Job and AuditLog keep their existing meanings.

### Storage decision and proposed shared change

The current schema has a unique registration and a meter. Fleet stores a separate code, specifications, optional price and service settings in a validated `SystemSetting` record keyed by `fleet.asset.v1.<CODE>` with the equipment UUID in the value. The unique key protects simultaneous registrations. Fleet normalizes new codes to uppercase and checks registrations for collisions. Legacy equipment without a profile uses its registration as its code. Keep these keys reserved for Fleet and use the equipment API for changes. The generic owner settings editor can bypass Fleet validation. Invalid or duplicate profile data requires owner review.

The adapter reads the profile set for code searches and mapping. This is appropriate for the demo fleet but lacks a database foreign key to Equipment. A proposed, **unapplied** change for Member 1 is an optional one-to-one `Equipment.profile` relation with an `EquipmentProfile` table, `equipmentId` UUID primary and foreign key, unique `code`, `specifications`, nullable `rateAmount` Decimal(16,2), `rateUnit` RateUnit, `intervalHours` and `lastServiceHours` Decimal(16,4). Enforce rate pairing, nonnegative values and a positive interval. Migrate valid profiles only after coordination.

## Local setup

Follow the [repository setup](../README.md) for Node, dependencies, local environment and PostgreSQL with btree_gist. From the repository root, use a dedicated local development database with `NODE_ENV=development` and `ALLOW_DEMO_SEED=true`. Confirm the target before migrating or seeding. Never seed production.

```sh
npm run db:generate
npm run db:migrate
npm run db:seed
npx --no-install tsx apps/api/src/modules/fleet/fleet.seed.ts
npm run dev
```

The shared seed requires an empty development database or its existing demo marker. The supplemental seed requires the marker, a loopback host and database name `agriflow` or `agriflow_fleet_test_<digits>`. It adds missing profiles only. Rerunning it leaves prior profiles and base records intact. A missing expected demo asset or conflicting code aborts the transaction.

The fictional Dharti Agri Rentals data covers eight tractors (TR), five seed drills (SD), two combine harvesters (CH), two straw reapers (SR) and three rotavators (RT). Rates, meters, service baselines, intervals, specifications and operational conditions are illustrative development values. The shared seed models drills and reapers as metered units and rotavators as unpowered attachments compatible with tractors. Fleet preserves those existing classifications and links. New implements can be explicitly marked non-powered.

## Equipment API

Paths below are relative to `/api/v1/equipment`. Use the standard [JSON envelope and authentication](API_CONTRACT.md). OWNER, DISPATCHER and MECHANIC can read equipment. Mechanics receive no rental rates. Only OWNER may write. Availability also requires schedule read permission. Operators and farmers have no direct Fleet access.

| Method | Suffix | Input and result |
| --- | --- | --- |
| GET | collection | Standard page, limit, q, status, sort and order plus optional typeId and isAttachment=true/false. Searches code, registration, name and type. Returns Row-compatible equipment and paging metadata. |
| GET | `/summary` | Fleet-wide total, available, assigned (RESERVED or IN_USE), unavailable (MAINTENANCE, BREAKDOWN or RETIRED) and retired subset. |
| GET | `/types` | Equipment types, service defaults, selectable hourly or per-acre services and equipment references. |
| POST | `/types` | Name and optional serviceId. Returns 201. |
| GET | `/:id` | Details, physical status, compatible references, service history, calculated maintenance and applicable pricing. |
| POST | collection | Mutable fields plus code, typeId, isAttachment and optional registration. Defaults to AVAILABLE. Returns 201. |
| PATCH | `/:id` | Send all mutable fields and updatedAt. Code, registration, type, category and status are excluded. |
| POST | `/:id/meter-readings` | updatedAt and absolute engineHours as a decimal string. |
| POST | `/:id/status` | updatedAt, status, verified boolean and reason of 3–300 characters. Idle AVAILABLE equipment may enter MAINTENANCE or BREAKDOWN. Returning to AVAILABLE requires verified=true and closed service, fault and repair records. |
| POST | `/:id/retire` | updatedAt and reason of 3–300 characters. AVAILABLE or MAINTENANCE may become RETIRED permanently. No hard delete. |
| GET | `/availability` | equipmentId, optional attachmentId, start and end with timezone offsets. Returns eligibility and reasons. |

Mutable fields are `name`, `specifications`, `rate`, `engineHours`, `intervalHours`, `lastServiceHours` and the full `compatibleIds` array. Use a nonnegative decimal string for a machine meter. Optional service fields use decimal strings or null. An interval must be positive and a last-service reading cannot exceed the current reading. Unpowered attachments use null for all three hour fields. The shared non-null database meter uses zero for new attachments. An attachment has no usable engine meter.

A registration request using a real type UUID from the catalog would have this shape. Replace the placeholder before sending.

```json
{
  "code": "TR-009",
  "name": "Tractor 09",
  "typeId": "<type UUID>",
  "isAttachment": false,
  "specifications": "45 HP diesel",
  "rate": { "amount": "1050.00", "unit": "HOUR" },
  "engineHours": "245.5",
  "intervalHours": "250",
  "lastServiceHours": "0",
  "compatibleIds": []
}
```

Validation failures return 400, unauthorized requests 401 or 403, missing records 404 and stale, duplicate or conflicting writes 409. Unsupported commands including DELETE return 501 for an authorized owner. A status change never creates a repair, releases an allocation or completes a job. Active allocations and unfinished jobs prevent these manual status changes.

## Member 1 · Scheduling

- Use `id` as `equipmentId`, `typeId` as the equipment type UUID and `serviceId` as the optional service mapping. Use `isAttachment=false` for a primary machine. If specified, the attachment must have `isAttachment=true` and a matching EquipmentCompatibility pair. Equipment codes and registrations are display identifiers.
- Rate is null or `{ amount, unit }` with an INR decimal string and HOUR or ACRE. Equipment overrides take precedence in Fleet, followed by the latest effective RentalRate for the type's service. `rateSource` identifies EQUIPMENT or SERVICE. Booking owns the actual rate snapshot. Fleet does not change booking amounts.
- For an advisory check in an existing transaction, import `checkAvailability` from `fleet.availability.ts` and pass `tx` and `{ equipmentId, attachmentId?, start, end }`. Times are ISO strings with offsets. The UI accepts IST and sends UTC. The response includes `available`, `reasons` and per-resource status and reasons. The check uses Member 1's half-open interval comparison. Adjacent bookings may touch.
- MAINTENANCE, BREAKDOWN, RETIRED, unresolved breakdowns and in-progress maintenance block the resource. ACTIVE allocations on either side of a pair cause ALLOCATION_CONFLICT when they overlap. RESERVED and IN_USE require a recorded allocation, otherwise MISSING_ALLOCATION blocks dispatch. A different slot can be free. PRIMARY_MACHINE_REQUIRED and INCOMPATIBLE_ATTACHMENT indicate incorrect resource selection.
- This read reserves nothing. Scheduling owns final transaction checks, locks, travel, operators, allocation writes and disruption handling. Its existing code reads the same equipment and compatibility rows. The optional Fleet helper is available for integration without changing scheduling here.

## Member 2 · Jobs and meters

Use the authorized job and its allocation to identify the machine, operator and optional attachment. The owner's manual meter endpoint requires the latest version and an absolute, non-decreasing reading with up to four decimal places. A started, unfinished job blocks manual meter changes. The endpoint grants no operator permissions.

For verified completion, pass the shared `CompletedJob` through `VerifiedUsage.record(input, tx)`. The eventual receiver must validate the confirmed job, assignment, farmer and readings against persisted data, enforce `known meter <= startMeter <= endMeter`, and apply the absolute end reading once per job in the caller's transaction. Billable hours do not replace physical usage. Automatic completion, financial posting and binding the full VerifiedUsage receiver remain outside P0.2.

## Service indicators

Use the later of the configured baseline and completed service readings. Subtract that from the current meter to obtain hours since service. The first open service due reading takes priority over last service plus interval. The interval falls back from the asset setting to the applicable rule or shortest type interval. Remaining and overdue hours are separately clamped at zero. The final 10% of an interval is an advisory DUE_SOON threshold. Equality is DUE. Beyond that is OVERDUE. Missing inputs yield UNCONFIGURED and unmetered implements yield NOT_APPLICABLE. These alerts alone never change physical status.

## Verification

1. Sign in at [Fleet](http://localhost:5173/fleet) with the local owner demo account. Check the summary and filter by Tractor and Maintenance. TR-008 should be 45 h overdue in the unchanged demo.
2. Add a tractor with the example readings and link an available rotavator. Check the detail screen and test an unbooked time window. Repeat the code and try a negative price. Both must fail.
3. Edit the meter to 250 h, then try lowering it. Verify the due indicator and rejection. Take idle equipment offline and check the time window again. Confirm readiness and return it to service. Deactivate with a reason and reload. The history remains visible.
4. Verify read-only dispatcher and mechanic screens. Check pricing is hidden for mechanics and the operator and farmer routes are forbidden. Repeat on a narrow viewport.
5. Run the standard checks below. Enable database tests only against a disposable seeded development database.

```powershell
npm run lint
npm run typecheck
$env:RUN_DB_TESTS = "true"
npm run test
npm run build
```
