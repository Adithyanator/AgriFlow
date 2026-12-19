# PostgreSQL schema

The [Prisma schema](../apps/api/prisma/schema.prisma) defines 65 models. Every model includes a UUID id, createdAt and updatedAt. Store instants in timestamptz, render Asia/Kolkata and express money in INR using Decimal(16,2). Area, meters and quantities use Decimal(16,4). Keep original land units and link the effective conversion by district. Restrict historical entity deletion. Use statuses for cancellations and reversals.

## Reservation concurrency

The second migration requires btree_gist. An AFTER trigger mirrors each active ResourceAllocation into a SQL-only allocation_slot table in the same transaction. Machine and attachment UUIDs share the equipment namespace. Operators have a separate namespace. A GiST exclusion constraint rejects overlapping half-open [start, end) ranges per resource even across concurrent sessions. Adjacent allocations can touch. A partial unique index permits one active allocation per booking. Updating to RELEASED removes the slots. Keep the SQL trigger, partial indexes and extension when reviewing future Prisma drift. Never substitute db push for migrations.

Scheduling commands must validate capacity, operator availability, equipment status, compatibility and weather in a single transaction, including travel buffers in reserved times. Lock related records in stable order. Map exclusion violations (23P01) to 409 and retry serialization failures with a bounded policy. The current scheduling mutation returns 501. The integration suite races competing inserts for machine, attachment, operator and cross-column conflicts.

## Financial and stock consistency

Invoice.issueKey and the nullable unique jobId and rentalId on InvoiceLine protect issue retries and duplicate billing. Payment.idempotencyKey and optional unique provider reference protect receipt retries. A pair of invoice and payment is unique. Before implementing financial writes lock invoice and payment rows, compare the original payload on retry, verify the same farmer, prevent over-allocation and commit allocations, statuses and audit together. Return the original receipt only for an exact replay. Jobs, repair usage, deposits and refunds have unique source links where applicable.

Compute open dues from non-void issued line totals with invoice tax less POSTED allocations. The seeded machine-hire scenario uses 0% tax. Review applicable tax before real use. Dashboard revenue is the pre-tax line total, collections are applied receipts and alerts count open service records. No general ledger or persisted customer balance. Deposits stay separate. Stock is the sum of signed movements. Repair consumption must be negative and linked to the repair in the same transaction. Maintain the matching status history and audit actor for every transition.

## Relationship diagram

```mermaid
erDiagram
User ||--o{ Session : user
User ||--o{ AuditLog : actor
User |o--o| Farmer : user
Village ||--o{ Farmer : village
District ||--o{ Village : district
District ||--o{ LandConversionRule : district
Farmer ||--o{ Field : farmer
Village ||--o{ Field : village
Crop ||--o{ Field : crop
Season ||--o{ Field : season
LandConversionRule |o--o{ Field : conversion
FarmerGroup ||--o{ FarmerGroupMember : group
Farmer ||--o{ FarmerGroupMember : farmer
FarmerGroup ||--o{ GroupRate : group
RentalService ||--o{ GroupRate : service
Farmer |o--o{ Enquiry : farmer
User ||--o{ Enquiry : capturedBy
Enquiry ||--o{ EnquiryAttachment : enquiry
RentalService ||--o{ RentalRate : service
Field ||--o{ Booking : field
Enquiry |o--o| Booking : enquiry
RentalService ||--o{ Booking : service
FarmerGroup |o--o{ Booking : group
FarmerGroup ||--o{ BookingGroup : group
Booking ||--o| BookingGroup : booking
Booking ||--o{ BookingStatusHistory : booking
User ||--o{ BookingStatusHistory : actor
Booking ||--o| QueueEntry : booking
Booking ||--o{ ResourceAllocation : booking
Equipment ||--o{ ResourceAllocation : equipment
Equipment |o--o{ ResourceAllocation : attachment
Operator ||--o{ ResourceAllocation : operator
User ||--o| Operator : user
Operator ||--o{ OperatorAvailability : operator
Village ||--o{ VillageTravelTime : origin
Village ||--o{ VillageTravelTime : destination
Village ||--o{ RainfallRecord : village
User ||--o{ RainfallRecord : recordedBy
Crop ||--o| WeatherRule : crop
Booking ||--o{ RescheduleEvent : booking
User ||--o{ RescheduleEvent : actor
EquipmentType ||--o{ Equipment : type
RentalService |o--o{ EquipmentType : service
Equipment ||--o{ EquipmentCompatibility : machine
Equipment ||--o{ EquipmentCompatibility : attachment
ResourceAllocation ||--o| Job : allocation
Job ||--o{ JobDowntime : job
Job ||--o{ JobPhoto : job
Job ||--o| FarmerConfirmation : job
Job ||--o{ FuelLog : job
Equipment ||--o{ FuelLog : equipment
Job ||--o{ JobStatusHistory : job
User ||--o{ JobStatusHistory : actor
EquipmentType ||--o{ MaintenanceRule : type
Equipment ||--o{ MaintenanceRecord : equipment
MaintenanceRule ||--o{ MaintenanceRecord : rule
Equipment ||--o{ Breakdown : equipment
Job |o--o{ Breakdown : job
User ||--o{ Breakdown : reportedBy
User |o--o{ RepairTask : mechanic
Breakdown |o--o{ RepairTask : breakdown
MaintenanceRecord |o--o{ RepairTask : maintenance
SparePart ||--o{ PartCompatibility : part
EquipmentType ||--o{ PartCompatibility : type
SparePart ||--o{ StockMovement : part
User ||--o{ StockMovement : actor
RepairTask ||--o{ RepairPartUsage : task
StockMovement ||--o| RepairPartUsage : movement
RentalService ||--o{ Tool : service
Tool ||--o{ ToolRental : tool
Farmer ||--o{ ToolRental : farmer
ToolRental ||--o{ ToolConditionRecord : rental
ToolRental ||--o| Deposit : rental
ToolRental ||--o{ DamageAssessment : rental
Deposit ||--o| Refund : deposit
Farmer ||--o{ Invoice : farmer
Invoice ||--o{ InvoiceLine : invoice
Job |o--o| InvoiceLine : job
ToolRental |o--o| InvoiceLine : rental
Farmer ||--o{ Payment : farmer
Invoice ||--o{ PaymentAllocation : invoice
Payment ||--o{ PaymentAllocation : payment
Invoice ||--o| CreditArrangement : invoice
Equipment |o--o{ Expense : equipment
Operator ||--o{ OperatorTimesheet : operator
Job ||--o| OperatorTimesheet : job
PayrollRecord |o--o{ OperatorTimesheet : payroll
Operator ||--o{ PayrollRecord : operator
Equipment ||--o{ SubsidyClaim : equipment
Equipment ||--o{ Loan : equipment
Loan ||--o{ LoanInstallment : loan
User ||--o{ Notification : user
```

## Field inventory

| Model                  | Domain columns                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| User                   | email, passwordHash, name, role, active                                                                                    |
| Session                | userId, expiresAt, revokedAt                                                                                               |
| AuditLog               | actorId, action, entity, entityId, reason, payload                                                                         |
| Farmer                 | userId, name, phone, villageId, demo                                                                                       |
| District               | name                                                                                                                       |
| Village                | name, districtId                                                                                                           |
| LandConversionRule     | districtId, unit, acresPerUnit, validFrom, illustrative                                                                    |
| Field                  | farmerId, villageId, name, cropId, seasonId, area, unit, conversionId                                                      |
| Crop                   | name                                                                                                                       |
| Season                 | name, startsAt, endsAt                                                                                                     |
| FarmerGroup            | name                                                                                                                       |
| FarmerGroupMember      | groupId, farmerId                                                                                                          |
| GroupRate              | groupId, serviceId, rate, unit, validFrom                                                                                  |
| Enquiry                | farmerId, contactName, phone, source, receivedAt, status, notes, capturedById                                              |
| EnquiryAttachment      | enquiryId, storageKey, mimeType                                                                                            |
| RentalService          | name, unit                                                                                                                 |
| RentalRate             | serviceId, amount, validFrom, illustrative                                                                                 |
| Booking                | fieldId, enquiryId, serviceId, groupId, requestedDate, estimatedArea, estimatedDuration, status, appliedRentalRate, reason |
| BookingGroup           | groupId, bookingId, batchId                                                                                                |
| BookingStatusHistory   | bookingId, status, actorId, reason                                                                                         |
| QueueEntry             | bookingId, requestedAt, urgency, weatherReady, estimatedMinutes, overrideReason, priority                                  |
| ResourceAllocation     | bookingId, equipmentId, attachmentId, operatorId, scheduledStart, scheduledEnd, status                                     |
| Operator               | userId, hourlyWage                                                                                                         |
| OperatorAvailability   | operatorId, startsAt, endsAt, available                                                                                    |
| VillageTravelTime      | originId, destinationId, minutes                                                                                           |
| RainfallRecord         | villageId, measuredAt, millimeters, recordedById                                                                           |
| WeatherRule            | cropId, thresholdMm, windowDays                                                                                            |
| RescheduleEvent        | bookingId, previousStart, newStart, reason, actorId                                                                        |
| Equipment              | name, registration, typeId, status, engineHours, isAttachment                                                              |
| EquipmentType          | name, serviceId                                                                                                            |
| EquipmentCompatibility | machineId, attachmentId                                                                                                    |
| Job                    | allocationId, status, startMeter, endMeter, actualArea, startedAt, finishedAt                                              |
| JobDowntime            | jobId, startedAt, endedAt, reason, billable                                                                                |
| JobPhoto               | jobId, storageKey                                                                                                          |
| FarmerConfirmation     | jobId, confirmedAt, method, signatureKey                                                                                   |
| FuelLog                | jobId, equipmentId, liters, cost, filledAt                                                                                 |
| JobStatusHistory       | jobId, status, actorId                                                                                                     |
| MaintenanceRule        | typeId, intervalHours, description, illustrative                                                                           |
| MaintenanceRecord      | equipmentId, ruleId, dueHours, performedHours, performedAt, status                                                         |
| Breakdown              | equipmentId, jobId, reportedById, reason, reportedAt, expectedAvailableAt, status                                          |
| RepairTask             | mechanicId, breakdownId, maintenanceId, status, notes                                                                      |
| SparePart              | sku, name, minimumStock                                                                                                    |
| PartCompatibility      | partId, typeId                                                                                                             |
| StockMovement          | partId, quantity, kind, unitCost, actorId                                                                                  |
| RepairPartUsage        | taskId, movementId                                                                                                         |
| Tool                   | code, name, status, serviceId                                                                                              |
| ToolRental             | toolId, farmerId, checkedOutAt, dueAt, returnedAt, dailyRate, lateDailyRate, status                                        |
| ToolConditionRecord    | rentalId, stage, condition, photoKey                                                                                       |
| Deposit                | rentalId, amount, status                                                                                                   |
| DamageAssessment       | rentalId, amount, reason                                                                                                   |
| Refund                 | depositId, amount, refundedAt                                                                                              |
| Invoice                | number, farmerId, issueKey, issuedAt, dueAt, status, taxPercent                                                            |
| InvoiceLine            | invoiceId, jobId, rentalId, description, quantity, unitPrice                                                               |
| Payment                | farmerId, idempotencyKey, reference, amount, method, status, paidAt                                                        |
| PaymentAllocation      | invoiceId, paymentId, amount                                                                                               |
| CreditArrangement      | invoiceId, dueAt, status, notes                                                                                            |
| Expense                | equipmentId, category, amount, incurredAt                                                                                  |
| OperatorTimesheet      | operatorId, jobId, hours, payrollId                                                                                        |
| PayrollRecord          | operatorId, startsAt, endsAt, hourlyWage, status                                                                           |
| SubsidyClaim           | equipmentId, kind, percentage, amount, status, documentKeys                                                                |
| Loan                   | equipmentId, principal, lender, status                                                                                     |
| LoanInstallment        | loanId, dueAt, amount, paidAt                                                                                              |
| Notification           | userId, title, message, readAt                                                                                             |
| NotificationTemplate   | key, language, body                                                                                                        |
| SystemSetting          | key, value, description                                                                                                    |
