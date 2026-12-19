# Member 2 · Farmer and Field Operations

Start on `feature/field-operations` after the [shared setup](../README.md). Work in apps/web/src/features/<module> and apps/api/src/modules/<module>. Propose shared edits to Member 1.

| Module        | Owned routes                                                                       | Entities and dependencies                                    | API                                              |
| ------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| requests      | /requests                                                                          | Enquiry EnquiryAttachment NotificationTemplate               | /requests                                        |
| farmers       | /farmers, /farmers/new, /farmers/:id                                               | Farmer Village District                                      | /farmers, /villages                              |
| fields        | /fields                                                                            | Field LandConversionRule Crop Season                         | /fields                                          |
| groups        | /groups                                                                            | FarmerGroup FarmerGroupMember GroupRate                      | /groups                                          |
| jobs          | /jobs, /jobs/:id, /operator, /operator/jobs, /operator/jobs/:id, /operator/history | Job JobDowntime JobPhoto FarmerConfirmation JobStatusHistory | /jobs                                            |
| fuel          | /fuel                                                                              | FuelLog                                                      | /fuel                                            |
| farmer-portal | /farmer, /farmer/bookings, /farmer/fields, /farmer/invoices, /farmer/payments      | Farmer Field Booking Invoice Payment PaymentAllocation       | /khata, /bookings, /fields, /invoices, /payments |

## Implementation order

Capture the enquiry → find or register the farmer and fields → send BookingInput → create the assigned job → verify usage and send CompletedJob → expose the scoped portal.

Read services and allocations from Member 1. Send usage to Member 3 and consume their scoped invoices and receipts.

| Port                 | DTO             | Receiver contract                                                                                       |
| -------------------- | --------------- | ------------------------------------------------------------------------------------------------------- |
| BookingIntake.create | BookingInput    | Resolve farmer from field, check membership, snapshot rate and preserve request time. Return bookingId. |
| JobAssignment.assign | AllocationInput | Look up the active allocation in the same transaction. Create one job and return jobId.                 |
| VerifiedUsage.record | CompletedJob    | Recheck ownership and confirmation. Write job charges, service and timesheet inputs exactly once.       |

## Priorities and acceptance

### P0

- Record calls, missed calls and voice notes with contact, timestamp and pending state. Convert once, mark processed and generate Hindi text manually.
- Find by phone or village and register each farmer once. Show history, memberships and dues.
- Preserve field unit, crop and season and convert bigha with a versioned district rule.
- Limit mobile jobs to assignee, validate meters and area, pause/resume, exclude downtime, save fuel and finished photo, require farmer verification before completion.
- Resolve village and district from farmer and field records.

### P1

- Verify membership, select an agreed rate and batch group work without losing farmer ownership.
- Link diesel quantity and cost to the assigned machine and job.
- Offer consent-based straw reaper follow-up after harvest.

### P2

- Refine farmer portal filters and Hindi follow-up copy.

Demonstrate contact capture, conversion, measured downtime, farmer confirmation and a single verified handoff. Cross-farmer and cross-operator access must fail. Cover successful, forbidden, duplicate and rollback cases. Run the four checks in the README. Mark the [matrix](REQUIREMENTS_MATRIX.md) only when behaviour is verified.
