# Member 2 integration notes

Implementation branch: `feature/field-operations`. The user explicitly authorized necessary shared schema and contract changes during implementation. Router, layouts and existing permissions remain unchanged.

## Inspection findings and requested coordination

- Farmer currently stores name, phone, village and demo only. Alternate phone, language, address, notes and archive status need a migration.
- Field stores original area/unit and conversion rule reference, but no immutable factor/canonical-acreage snapshot, coordinates or active flag. Existing rule versions must remain immutable. Request factor and canonical acreage columns before claiming historical conversion persistence.
- Enquiry supports CALL, MISSED_CALL, WHATSAPP_VOICE and PENDING/PROCESSED only. Callback, staff assignment, service/field/date/area intake and follow-up links require agreed columns. Keep existing enums.
- BookingIntake has no implementation and BookingInput omits enquiryId/request timestamp. A safe conversion must atomically link the enquiry, preserve receivedAt for queue ordering, snapshot rates and prevent duplicates. No scheduling engine will be duplicated here.
- JobDowntime lacks engine-running and approved adjustment fields. Never subtract all wall-clock downtime from meter hours. Requested columns: engineRunning, approvedEngineHours, approvedById, approvedAt.
- FarmerConfirmation has no dispute status/reason, farmer reference or acknowledgement text. Request explicit evidence and dispute fields. A mere row must not imply confirmation.
- Job lacks completedAt and persisted usage totals. Request immutable completion totals and durable delivery marker. VerifiedUsage is only an interface, without a bound implementation. Completion must fail atomically when the real receiver is absent.
- FuelLog requires a job and lacks unit price, operator, meter, receipt and idempotency key. Machine-only fills cannot be safely represented. Request these columns and nullable jobId.
- Groups lack representative, village, contact, notes and rate validUntil. Preserve append-only effective rates.
- Breakdown creation and booking completion/disruption services are unimplemented. Request typed transaction-bound implementations; do not call internal HTTP or duplicate repairs.
- Harvest follow-up needs a unique sourceJobId on enquiry or booking, plus a service classifier rather than matching service names.
- Dispatcher finance/fuel access is denied by existing permissions. UI must respect this until Member 1 approves permission changes.
- Seed bigha factor is illustrative 0.625, not the requested illustrative 0.25. Preserve shared seed; use a separate fictional scenario after migration coordination.

## Delivery policy

Implement supported domain writes in owned modules with strict local command schemas, existing response envelopes and audited transactions. Add routes before resource fallback handlers. Fail unavailable integration actions explicitly; never report finance or scheduling success without a bound receiver. No new dependencies planned.


## First functional milestone

Added additive Prisma migration `20261219000200_field_operations` for CRM, immutable field conversion snapshots, enquiry context/callback/follow-up, explicit downtime approvals, confirmation/disputes, fuel metadata and completion totals. Existing records are preserved; legacy acreage is backfilled where a conversion is known. Existing schema enums are unchanged. The findings above describe the original baseline and coordination context.

Owned modules now implement farmer/field writes, request updates and booking-intake adapter, assigned-job execution, authenticated photo/audio reads, owner-approved engine downtime, farmer dispute resolution, exact fuel costs and idempotent verified completion through transaction-bound ports. New fields use existing Decimal conventions. Shared BookingInput and CompletedJob carry optional source and usage detail without breaking existing callers.

The live application intentionally leaves `intakePorts.booking`, `ports.completeBooking`, `ports.verifiedUsage` and `breakdownPorts.reporting` unbound. Members 1/3 must bind real services at bootstrap. Tests bind controlled transaction adapters to verify success, retry and rollback; they do not prove production finance or scheduling is implemented.

Initial verification: lint, typecheck and production build passed; all 75 tests passed with PostgreSQL 18.3 in an isolated seeded database. The plain sandbox test invocation could not open Supertest's loopback socket; the approved run with database tests enabled passed. No dependency changes were needed.
