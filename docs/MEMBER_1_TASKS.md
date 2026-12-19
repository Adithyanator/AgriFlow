# Member 1 · Core Engine and Architecture

Start on `feature/core-scheduling` after the [shared setup](../README.md). Work in apps/web/src/features/<module> and apps/api/src/modules/<module>. Coordinate packages/shared, schema, migrations, shell and CI.

| Module        | Owned routes                                    | Entities and dependencies                                                          | API                   |
| ------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------- |
| auth          | /login, /profile                                | User Session AuditLog                                                              | /auth                 |
| users         | /admin/users                                    | User AuditLog                                                                      | /users                |
| bookings      | /bookings, /bookings/new, /bookings/:id, /queue | Booking BookingGroup BookingStatusHistory RentalService RentalRate QueueEntry      | /bookings, /queue     |
| scheduling    | /schedule, /availability                        | ResourceAllocation Operator OperatorAvailability VillageTravelTime RescheduleEvent | /schedule, /operators |
| weather       | /weather                                        | RainfallRecord WeatherRule                                                         | /weather              |
| notifications | /notifications                                  | Notification NotificationTemplate                                                  | /notifications        |
| settings      | /settings                                       | SystemSetting                                                                      | /settings             |

## Implementation order

Confirm permissions and migration boundaries → accept validated booking intake → allocate within a transaction → publish a job through JobAssignment → handle disruption and notify.

Member 2 supplies field and group membership. Member 3 supplies equipment status and invalidations. Supply Member 2 with allocation IDs and times.

| Port                            | DTO             | Receiver contract                                                                                       |
| ------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------- |
| BookingIntake.create            | BookingInput    | Resolve farmer from field, check membership, snapshot rate and preserve request time. Return bookingId. |
| JobAssignment.assign            | AllocationInput | Look up the active allocation in the same transaction. Create one job and return jobId.                 |
| AllocationDisruption.invalidate | Unavailable     | Include affected attachments. Release allocations, mark rescheduling, audit and return bookingIds.      |

## Priorities and acceptance

### P0

- Sign in, restore a session, reject inactive users, revoke on logout and protect all resources by role.
- Validate farmer and field, service, area, duration and price before confirmation. Preserve cancellation reasons and reschedule history.
- Offer day/week assignments respecting attachments, operators, travel buffers and rain or breakdowns. Reject parallel overlaps and record reallocation.
- Filter operator availability by shift and overlapping assignments.

### P1

- Rank by original timestamp, crop urgency and weather readiness. Explain priority and ETA, protect old requests, audit every override with a reason.
- Record manual rainfall, compare crop threshold including soybean at 100 mm and suggest rescheduling for affected bookings.
- Show operational alerts only to the recipient and support reminders.
- Make business assumptions explicit and configurable through owner-only changes.

### P2

- Invite, disable and reassign staff with audit history.

Reject overlapping resources, stale status transitions and unreasoned overrides. A rainy or broken assignment re-enters the queue with its original time. Cover successful, forbidden, duplicate and rollback cases. Run the four checks in the README. Mark the [matrix](REQUIREMENTS_MATRIX.md) only when behaviour is verified.
