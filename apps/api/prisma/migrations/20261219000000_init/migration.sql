-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'DISPATCHER', 'OPERATOR', 'MECHANIC', 'FARMER');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('REQUESTED', 'QUEUED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'RESCHEDULE_REQUIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('ASSIGNED', 'IN_PROGRESS', 'PAUSED', 'AWAITING_CONFIRMATION', 'COMPLETED');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'IN_USE', 'MAINTENANCE', 'BREAKDOWN', 'RETIRED');

-- CreateEnum
CREATE TYPE "ToolRentalStatus" AS ENUM ('ACTIVE', 'OVERDUE', 'RETURNED', 'SETTLED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID');

-- CreateEnum
CREATE TYPE "BreakdownStatus" AS ENUM ('REPORTED', 'ASSIGNED', 'IN_REPAIR', 'RESOLVED');

-- CreateEnum
CREATE TYPE "SubsidyStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'RECEIVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EnquirySource" AS ENUM ('CALL', 'MISSED_CALL', 'WHATSAPP_VOICE');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('PENDING', 'PROCESSED');

-- CreateEnum
CREATE TYPE "LandUnit" AS ENUM ('ACRE', 'BIGHA', 'HECTARE');

-- CreateEnum
CREATE TYPE "RateUnit" AS ENUM ('HOUR', 'ACRE', 'DAY');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'UPI');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'POSTED', 'FAILED', 'REVERSED');

-- CreateEnum
CREATE TYPE "ToolStatus" AS ENUM ('AVAILABLE', 'RENTED', 'REPAIR', 'RETIRED');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('HELD', 'REFUNDED', 'WITHHELD');

-- CreateEnum
CREATE TYPE "ConditionStage" AS ENUM ('OUT', 'RETURN');

-- CreateEnum
CREATE TYPE "WageStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID');

-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('RECEIPT', 'CONSUMPTION', 'CORRECTION');

-- CreateEnum
CREATE TYPE "AllocationStatus" AS ENUM ('ACTIVE', 'RELEASED');

-- CreateEnum
CREATE TYPE "CreditStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "ClaimType" AS ENUM ('HARVESTER', 'OTHER');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "reason" TEXT,
    "payload" JSONB,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Farmer" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "userId" UUID,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "villageId" UUID NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Farmer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "District" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "District_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Village" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "districtId" UUID NOT NULL,

    CONSTRAINT "Village_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandConversionRule" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "districtId" UUID NOT NULL,
    "unit" "LandUnit" NOT NULL,
    "acresPerUnit" DECIMAL(16,4) NOT NULL,
    "validFrom" TIMESTAMPTZ(3) NOT NULL,
    "illustrative" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LandConversionRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Field" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "farmerId" UUID NOT NULL,
    "villageId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "cropId" UUID NOT NULL,
    "seasonId" UUID NOT NULL,
    "area" DECIMAL(16,4) NOT NULL,
    "unit" "LandUnit" NOT NULL,
    "conversionId" UUID,

    CONSTRAINT "Field_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Crop" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Crop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Season" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Season_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmerGroup" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "FarmerGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmerGroupMember" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "groupId" UUID NOT NULL,
    "farmerId" UUID NOT NULL,

    CONSTRAINT "FarmerGroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupRate" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "groupId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "rate" DECIMAL(16,2) NOT NULL,
    "unit" "RateUnit" NOT NULL,
    "validFrom" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "GroupRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enquiry" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "farmerId" UUID,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "source" "EnquirySource" NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "capturedById" UUID NOT NULL,

    CONSTRAINT "Enquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnquiryAttachment" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "enquiryId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,

    CONSTRAINT "EnquiryAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalService" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "RateUnit" NOT NULL,

    CONSTRAINT "RentalService_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalRate" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "serviceId" UUID NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "validFrom" TIMESTAMPTZ(3) NOT NULL,
    "illustrative" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RentalRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "fieldId" UUID NOT NULL,
    "enquiryId" UUID,
    "serviceId" UUID NOT NULL,
    "groupId" UUID,
    "requestedDate" TIMESTAMPTZ(3) NOT NULL,
    "estimatedArea" DECIMAL(16,4) NOT NULL,
    "estimatedDuration" DECIMAL(16,4) NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'REQUESTED',
    "appliedRentalRate" DECIMAL(16,2),
    "reason" TEXT,

    CONSTRAINT "Booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingGroup" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "groupId" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "batchId" UUID NOT NULL,

    CONSTRAINT "BookingGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingStatusHistory" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "bookingId" UUID NOT NULL,
    "status" "BookingStatus" NOT NULL,
    "actorId" UUID NOT NULL,
    "reason" TEXT,

    CONSTRAINT "BookingStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QueueEntry" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "bookingId" UUID NOT NULL,
    "requestedAt" TIMESTAMPTZ(3) NOT NULL,
    "urgency" INTEGER NOT NULL DEFAULT 0,
    "weatherReady" BOOLEAN NOT NULL DEFAULT false,
    "estimatedMinutes" INTEGER,
    "overrideReason" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "QueueEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceAllocation" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "bookingId" UUID NOT NULL,
    "equipmentId" UUID NOT NULL,
    "attachmentId" UUID,
    "operatorId" UUID NOT NULL,
    "scheduledStart" TIMESTAMPTZ(3) NOT NULL,
    "scheduledEnd" TIMESTAMPTZ(3) NOT NULL,
    "status" "AllocationStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "ResourceAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Operator" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "userId" UUID NOT NULL,
    "hourlyWage" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "Operator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatorAvailability" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "operatorId" UUID NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "OperatorAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VillageTravelTime" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "originId" UUID NOT NULL,
    "destinationId" UUID NOT NULL,
    "minutes" INTEGER NOT NULL,

    CONSTRAINT "VillageTravelTime_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RainfallRecord" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "villageId" UUID NOT NULL,
    "measuredAt" TIMESTAMPTZ(3) NOT NULL,
    "millimeters" DECIMAL(16,4) NOT NULL,
    "recordedById" UUID NOT NULL,

    CONSTRAINT "RainfallRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeatherRule" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "cropId" UUID NOT NULL,
    "thresholdMm" DECIMAL(16,4) NOT NULL,
    "windowDays" INTEGER NOT NULL,

    CONSTRAINT "WeatherRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RescheduleEvent" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "bookingId" UUID NOT NULL,
    "previousStart" TIMESTAMPTZ(3) NOT NULL,
    "newStart" TIMESTAMPTZ(3),
    "reason" TEXT NOT NULL,
    "actorId" UUID NOT NULL,

    CONSTRAINT "RescheduleEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Equipment" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "registration" TEXT NOT NULL,
    "typeId" UUID NOT NULL,
    "status" "EquipmentStatus" NOT NULL DEFAULT 'AVAILABLE',
    "engineHours" DECIMAL(16,4) NOT NULL DEFAULT 0,
    "isAttachment" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentType" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "name" TEXT NOT NULL,
    "serviceId" UUID,

    CONSTRAINT "EquipmentType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentCompatibility" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "machineId" UUID NOT NULL,
    "attachmentId" UUID NOT NULL,

    CONSTRAINT "EquipmentCompatibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "allocationId" UUID NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'ASSIGNED',
    "startMeter" DECIMAL(16,4),
    "endMeter" DECIMAL(16,4),
    "actualArea" DECIMAL(16,4),
    "startedAt" TIMESTAMPTZ(3),
    "finishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobDowntime" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "jobId" UUID NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "endedAt" TIMESTAMPTZ(3),
    "reason" TEXT NOT NULL,
    "billable" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "JobDowntime_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobPhoto" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "jobId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,

    CONSTRAINT "JobPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarmerConfirmation" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "jobId" UUID NOT NULL,
    "confirmedAt" TIMESTAMPTZ(3) NOT NULL,
    "method" TEXT NOT NULL,
    "signatureKey" TEXT,

    CONSTRAINT "FarmerConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FuelLog" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "jobId" UUID NOT NULL,
    "equipmentId" UUID NOT NULL,
    "liters" DECIMAL(16,4) NOT NULL,
    "cost" DECIMAL(16,2) NOT NULL,
    "filledAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FuelLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobStatusHistory" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "jobId" UUID NOT NULL,
    "status" "JobStatus" NOT NULL,
    "actorId" UUID NOT NULL,

    CONSTRAINT "JobStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceRule" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "typeId" UUID NOT NULL,
    "intervalHours" DECIMAL(16,4) NOT NULL,
    "description" TEXT NOT NULL,
    "illustrative" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MaintenanceRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceRecord" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "equipmentId" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "dueHours" DECIMAL(16,4) NOT NULL,
    "performedHours" DECIMAL(16,4),
    "performedAt" TIMESTAMPTZ(3),
    "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Breakdown" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "equipmentId" UUID NOT NULL,
    "jobId" UUID,
    "reportedById" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "reportedAt" TIMESTAMPTZ(3) NOT NULL,
    "expectedAvailableAt" TIMESTAMPTZ(3),
    "status" "BreakdownStatus" NOT NULL DEFAULT 'REPORTED',

    CONSTRAINT "Breakdown_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairTask" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "mechanicId" UUID,
    "breakdownId" UUID,
    "maintenanceId" UUID,
    "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,

    CONSTRAINT "RepairTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SparePart" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minimumStock" INTEGER NOT NULL,

    CONSTRAINT "SparePart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartCompatibility" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "partId" UUID NOT NULL,
    "typeId" UUID NOT NULL,

    CONSTRAINT "PartCompatibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "partId" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "kind" "MovementType" NOT NULL,
    "unitCost" DECIMAL(16,2) NOT NULL,
    "actorId" UUID NOT NULL,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepairPartUsage" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "taskId" UUID NOT NULL,
    "movementId" UUID NOT NULL,

    CONSTRAINT "RepairPartUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tool" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "ToolStatus" NOT NULL DEFAULT 'AVAILABLE',
    "serviceId" UUID NOT NULL,

    CONSTRAINT "Tool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolRental" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "toolId" UUID NOT NULL,
    "farmerId" UUID NOT NULL,
    "checkedOutAt" TIMESTAMPTZ(3) NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,
    "returnedAt" TIMESTAMPTZ(3),
    "dailyRate" DECIMAL(16,2) NOT NULL,
    "lateDailyRate" DECIMAL(16,2) NOT NULL,
    "status" "ToolRentalStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "ToolRental_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolConditionRecord" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "rentalId" UUID NOT NULL,
    "stage" "ConditionStage" NOT NULL,
    "condition" TEXT NOT NULL,
    "photoKey" TEXT,

    CONSTRAINT "ToolConditionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deposit" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "rentalId" UUID NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "status" "DepositStatus" NOT NULL DEFAULT 'HELD',

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DamageAssessment" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "rentalId" UUID NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "DamageAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "depositId" UUID NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "refundedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "number" TEXT NOT NULL,
    "farmerId" UUID NOT NULL,
    "issueKey" TEXT NOT NULL,
    "issuedAt" TIMESTAMPTZ(3),
    "dueAt" TIMESTAMPTZ(3),
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "taxPercent" DECIMAL(16,4) NOT NULL DEFAULT 0,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceLine" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "invoiceId" UUID NOT NULL,
    "jobId" UUID,
    "rentalId" UUID,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(16,4) NOT NULL,
    "unitPrice" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "InvoiceLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "farmerId" UUID NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "reference" TEXT,
    "amount" DECIMAL(16,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "invoiceId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditArrangement" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "invoiceId" UUID NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "CreditStatus" NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,

    CONSTRAINT "CreditArrangement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "equipmentId" UUID,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "incurredAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperatorTimesheet" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "operatorId" UUID NOT NULL,
    "jobId" UUID NOT NULL,
    "hours" DECIMAL(16,4) NOT NULL,
    "payrollId" UUID,

    CONSTRAINT "OperatorTimesheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollRecord" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "operatorId" UUID NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "hourlyWage" DECIMAL(16,2) NOT NULL,
    "status" "WageStatus" NOT NULL DEFAULT 'DRAFT',

    CONSTRAINT "PayrollRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubsidyClaim" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "equipmentId" UUID NOT NULL,
    "kind" "ClaimType" NOT NULL,
    "percentage" DECIMAL(16,4) NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "status" "SubsidyStatus" NOT NULL DEFAULT 'DRAFT',
    "documentKeys" TEXT[],

    CONSTRAINT "SubsidyClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Loan" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "equipmentId" UUID NOT NULL,
    "principal" DECIMAL(16,2) NOT NULL,
    "lender" TEXT NOT NULL,
    "status" "LoanStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanInstallment" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "loanId" UUID NOT NULL,
    "dueAt" TIMESTAMPTZ(3) NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    "paidAt" TIMESTAMPTZ(3),

    CONSTRAINT "LoanInstallment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "userId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "readAt" TIMESTAMPTZ(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationTemplate" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "key" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "body" TEXT NOT NULL,

    CONSTRAINT "NotificationTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");

-- CreateIndex
CREATE INDEX "User_name_idx" ON "User"("name");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "Session_createdAt_idx" ON "Session"("createdAt");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "Session_revokedAt_idx" ON "Session"("revokedAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "AuditLog"("actorId");

-- CreateIndex
CREATE INDEX "AuditLog_entityId_idx" ON "AuditLog"("entityId");

-- CreateIndex
CREATE UNIQUE INDEX "Farmer_userId_key" ON "Farmer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Farmer_phone_key" ON "Farmer"("phone");

-- CreateIndex
CREATE INDEX "Farmer_createdAt_idx" ON "Farmer"("createdAt");

-- CreateIndex
CREATE INDEX "Farmer_name_idx" ON "Farmer"("name");

-- CreateIndex
CREATE INDEX "Farmer_villageId_idx" ON "Farmer"("villageId");

-- CreateIndex
CREATE UNIQUE INDEX "District_name_key" ON "District"("name");

-- CreateIndex
CREATE INDEX "District_createdAt_idx" ON "District"("createdAt");

-- CreateIndex
CREATE INDEX "Village_createdAt_idx" ON "Village"("createdAt");

-- CreateIndex
CREATE INDEX "Village_name_idx" ON "Village"("name");

-- CreateIndex
CREATE INDEX "Village_districtId_idx" ON "Village"("districtId");

-- CreateIndex
CREATE UNIQUE INDEX "Village_name_districtId_key" ON "Village"("name", "districtId");

-- CreateIndex
CREATE INDEX "LandConversionRule_createdAt_idx" ON "LandConversionRule"("createdAt");

-- CreateIndex
CREATE INDEX "LandConversionRule_districtId_idx" ON "LandConversionRule"("districtId");

-- CreateIndex
CREATE INDEX "LandConversionRule_validFrom_idx" ON "LandConversionRule"("validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "LandConversionRule_districtId_unit_validFrom_key" ON "LandConversionRule"("districtId", "unit", "validFrom");

-- CreateIndex
CREATE INDEX "Field_createdAt_idx" ON "Field"("createdAt");

-- CreateIndex
CREATE INDEX "Field_farmerId_idx" ON "Field"("farmerId");

-- CreateIndex
CREATE INDEX "Field_villageId_idx" ON "Field"("villageId");

-- CreateIndex
CREATE INDEX "Field_name_idx" ON "Field"("name");

-- CreateIndex
CREATE INDEX "Field_cropId_idx" ON "Field"("cropId");

-- CreateIndex
CREATE INDEX "Field_seasonId_idx" ON "Field"("seasonId");

-- CreateIndex
CREATE INDEX "Field_conversionId_idx" ON "Field"("conversionId");

-- CreateIndex
CREATE UNIQUE INDEX "Field_farmerId_name_key" ON "Field"("farmerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Crop_name_key" ON "Crop"("name");

-- CreateIndex
CREATE INDEX "Crop_createdAt_idx" ON "Crop"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Season_name_key" ON "Season"("name");

-- CreateIndex
CREATE INDEX "Season_createdAt_idx" ON "Season"("createdAt");

-- CreateIndex
CREATE INDEX "Season_startsAt_idx" ON "Season"("startsAt");

-- CreateIndex
CREATE INDEX "Season_endsAt_idx" ON "Season"("endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "FarmerGroup_name_key" ON "FarmerGroup"("name");

-- CreateIndex
CREATE INDEX "FarmerGroup_createdAt_idx" ON "FarmerGroup"("createdAt");

-- CreateIndex
CREATE INDEX "FarmerGroupMember_createdAt_idx" ON "FarmerGroupMember"("createdAt");

-- CreateIndex
CREATE INDEX "FarmerGroupMember_groupId_idx" ON "FarmerGroupMember"("groupId");

-- CreateIndex
CREATE INDEX "FarmerGroupMember_farmerId_idx" ON "FarmerGroupMember"("farmerId");

-- CreateIndex
CREATE UNIQUE INDEX "FarmerGroupMember_groupId_farmerId_key" ON "FarmerGroupMember"("groupId", "farmerId");

-- CreateIndex
CREATE INDEX "GroupRate_createdAt_idx" ON "GroupRate"("createdAt");

-- CreateIndex
CREATE INDEX "GroupRate_groupId_idx" ON "GroupRate"("groupId");

-- CreateIndex
CREATE INDEX "GroupRate_serviceId_idx" ON "GroupRate"("serviceId");

-- CreateIndex
CREATE INDEX "GroupRate_validFrom_idx" ON "GroupRate"("validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "GroupRate_groupId_serviceId_validFrom_key" ON "GroupRate"("groupId", "serviceId", "validFrom");

-- CreateIndex
CREATE INDEX "Enquiry_createdAt_idx" ON "Enquiry"("createdAt");

-- CreateIndex
CREATE INDEX "Enquiry_farmerId_idx" ON "Enquiry"("farmerId");

-- CreateIndex
CREATE INDEX "Enquiry_receivedAt_idx" ON "Enquiry"("receivedAt");

-- CreateIndex
CREATE INDEX "Enquiry_status_idx" ON "Enquiry"("status");

-- CreateIndex
CREATE INDEX "Enquiry_capturedById_idx" ON "Enquiry"("capturedById");

-- CreateIndex
CREATE UNIQUE INDEX "EnquiryAttachment_storageKey_key" ON "EnquiryAttachment"("storageKey");

-- CreateIndex
CREATE INDEX "EnquiryAttachment_createdAt_idx" ON "EnquiryAttachment"("createdAt");

-- CreateIndex
CREATE INDEX "EnquiryAttachment_enquiryId_idx" ON "EnquiryAttachment"("enquiryId");

-- CreateIndex
CREATE UNIQUE INDEX "RentalService_name_key" ON "RentalService"("name");

-- CreateIndex
CREATE INDEX "RentalService_createdAt_idx" ON "RentalService"("createdAt");

-- CreateIndex
CREATE INDEX "RentalRate_createdAt_idx" ON "RentalRate"("createdAt");

-- CreateIndex
CREATE INDEX "RentalRate_serviceId_idx" ON "RentalRate"("serviceId");

-- CreateIndex
CREATE INDEX "RentalRate_validFrom_idx" ON "RentalRate"("validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "RentalRate_serviceId_validFrom_key" ON "RentalRate"("serviceId", "validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_enquiryId_key" ON "Booking"("enquiryId");

-- CreateIndex
CREATE INDEX "Booking_createdAt_idx" ON "Booking"("createdAt");

-- CreateIndex
CREATE INDEX "Booking_fieldId_idx" ON "Booking"("fieldId");

-- CreateIndex
CREATE INDEX "Booking_serviceId_idx" ON "Booking"("serviceId");

-- CreateIndex
CREATE INDEX "Booking_groupId_idx" ON "Booking"("groupId");

-- CreateIndex
CREATE INDEX "Booking_requestedDate_idx" ON "Booking"("requestedDate");

-- CreateIndex
CREATE INDEX "Booking_status_idx" ON "Booking"("status");

-- CreateIndex
CREATE UNIQUE INDEX "BookingGroup_bookingId_key" ON "BookingGroup"("bookingId");

-- CreateIndex
CREATE INDEX "BookingGroup_createdAt_idx" ON "BookingGroup"("createdAt");

-- CreateIndex
CREATE INDEX "BookingGroup_groupId_idx" ON "BookingGroup"("groupId");

-- CreateIndex
CREATE INDEX "BookingGroup_batchId_idx" ON "BookingGroup"("batchId");

-- CreateIndex
CREATE INDEX "BookingStatusHistory_createdAt_idx" ON "BookingStatusHistory"("createdAt");

-- CreateIndex
CREATE INDEX "BookingStatusHistory_bookingId_idx" ON "BookingStatusHistory"("bookingId");

-- CreateIndex
CREATE INDEX "BookingStatusHistory_status_idx" ON "BookingStatusHistory"("status");

-- CreateIndex
CREATE INDEX "BookingStatusHistory_actorId_idx" ON "BookingStatusHistory"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "QueueEntry_bookingId_key" ON "QueueEntry"("bookingId");

-- CreateIndex
CREATE INDEX "QueueEntry_createdAt_idx" ON "QueueEntry"("createdAt");

-- CreateIndex
CREATE INDEX "QueueEntry_requestedAt_idx" ON "QueueEntry"("requestedAt");

-- CreateIndex
CREATE INDEX "ResourceAllocation_createdAt_idx" ON "ResourceAllocation"("createdAt");

-- CreateIndex
CREATE INDEX "ResourceAllocation_bookingId_idx" ON "ResourceAllocation"("bookingId");

-- CreateIndex
CREATE INDEX "ResourceAllocation_equipmentId_idx" ON "ResourceAllocation"("equipmentId");

-- CreateIndex
CREATE INDEX "ResourceAllocation_attachmentId_idx" ON "ResourceAllocation"("attachmentId");

-- CreateIndex
CREATE INDEX "ResourceAllocation_operatorId_idx" ON "ResourceAllocation"("operatorId");

-- CreateIndex
CREATE INDEX "ResourceAllocation_scheduledStart_idx" ON "ResourceAllocation"("scheduledStart");

-- CreateIndex
CREATE INDEX "ResourceAllocation_scheduledEnd_idx" ON "ResourceAllocation"("scheduledEnd");

-- CreateIndex
CREATE INDEX "ResourceAllocation_status_idx" ON "ResourceAllocation"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Operator_userId_key" ON "Operator"("userId");

-- CreateIndex
CREATE INDEX "Operator_createdAt_idx" ON "Operator"("createdAt");

-- CreateIndex
CREATE INDEX "OperatorAvailability_createdAt_idx" ON "OperatorAvailability"("createdAt");

-- CreateIndex
CREATE INDEX "OperatorAvailability_operatorId_idx" ON "OperatorAvailability"("operatorId");

-- CreateIndex
CREATE INDEX "OperatorAvailability_startsAt_idx" ON "OperatorAvailability"("startsAt");

-- CreateIndex
CREATE INDEX "OperatorAvailability_endsAt_idx" ON "OperatorAvailability"("endsAt");

-- CreateIndex
CREATE INDEX "VillageTravelTime_createdAt_idx" ON "VillageTravelTime"("createdAt");

-- CreateIndex
CREATE INDEX "VillageTravelTime_originId_idx" ON "VillageTravelTime"("originId");

-- CreateIndex
CREATE INDEX "VillageTravelTime_destinationId_idx" ON "VillageTravelTime"("destinationId");

-- CreateIndex
CREATE UNIQUE INDEX "VillageTravelTime_originId_destinationId_key" ON "VillageTravelTime"("originId", "destinationId");

-- CreateIndex
CREATE INDEX "RainfallRecord_createdAt_idx" ON "RainfallRecord"("createdAt");

-- CreateIndex
CREATE INDEX "RainfallRecord_villageId_idx" ON "RainfallRecord"("villageId");

-- CreateIndex
CREATE INDEX "RainfallRecord_measuredAt_idx" ON "RainfallRecord"("measuredAt");

-- CreateIndex
CREATE INDEX "RainfallRecord_recordedById_idx" ON "RainfallRecord"("recordedById");

-- CreateIndex
CREATE UNIQUE INDEX "RainfallRecord_villageId_measuredAt_key" ON "RainfallRecord"("villageId", "measuredAt");

-- CreateIndex
CREATE UNIQUE INDEX "WeatherRule_cropId_key" ON "WeatherRule"("cropId");

-- CreateIndex
CREATE INDEX "WeatherRule_createdAt_idx" ON "WeatherRule"("createdAt");

-- CreateIndex
CREATE INDEX "RescheduleEvent_createdAt_idx" ON "RescheduleEvent"("createdAt");

-- CreateIndex
CREATE INDEX "RescheduleEvent_bookingId_idx" ON "RescheduleEvent"("bookingId");

-- CreateIndex
CREATE INDEX "RescheduleEvent_previousStart_idx" ON "RescheduleEvent"("previousStart");

-- CreateIndex
CREATE INDEX "RescheduleEvent_newStart_idx" ON "RescheduleEvent"("newStart");

-- CreateIndex
CREATE INDEX "RescheduleEvent_actorId_idx" ON "RescheduleEvent"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "Equipment_registration_key" ON "Equipment"("registration");

-- CreateIndex
CREATE INDEX "Equipment_createdAt_idx" ON "Equipment"("createdAt");

-- CreateIndex
CREATE INDEX "Equipment_name_idx" ON "Equipment"("name");

-- CreateIndex
CREATE INDEX "Equipment_typeId_idx" ON "Equipment"("typeId");

-- CreateIndex
CREATE INDEX "Equipment_status_idx" ON "Equipment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentType_name_key" ON "EquipmentType"("name");

-- CreateIndex
CREATE INDEX "EquipmentType_createdAt_idx" ON "EquipmentType"("createdAt");

-- CreateIndex
CREATE INDEX "EquipmentType_serviceId_idx" ON "EquipmentType"("serviceId");

-- CreateIndex
CREATE INDEX "EquipmentCompatibility_createdAt_idx" ON "EquipmentCompatibility"("createdAt");

-- CreateIndex
CREATE INDEX "EquipmentCompatibility_machineId_idx" ON "EquipmentCompatibility"("machineId");

-- CreateIndex
CREATE INDEX "EquipmentCompatibility_attachmentId_idx" ON "EquipmentCompatibility"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentCompatibility_machineId_attachmentId_key" ON "EquipmentCompatibility"("machineId", "attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Job_allocationId_key" ON "Job"("allocationId");

-- CreateIndex
CREATE INDEX "Job_createdAt_idx" ON "Job"("createdAt");

-- CreateIndex
CREATE INDEX "Job_status_idx" ON "Job"("status");

-- CreateIndex
CREATE INDEX "Job_startedAt_idx" ON "Job"("startedAt");

-- CreateIndex
CREATE INDEX "Job_finishedAt_idx" ON "Job"("finishedAt");

-- CreateIndex
CREATE INDEX "JobDowntime_createdAt_idx" ON "JobDowntime"("createdAt");

-- CreateIndex
CREATE INDEX "JobDowntime_jobId_idx" ON "JobDowntime"("jobId");

-- CreateIndex
CREATE INDEX "JobDowntime_startedAt_idx" ON "JobDowntime"("startedAt");

-- CreateIndex
CREATE INDEX "JobDowntime_endedAt_idx" ON "JobDowntime"("endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "JobPhoto_storageKey_key" ON "JobPhoto"("storageKey");

-- CreateIndex
CREATE INDEX "JobPhoto_createdAt_idx" ON "JobPhoto"("createdAt");

-- CreateIndex
CREATE INDEX "JobPhoto_jobId_idx" ON "JobPhoto"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "FarmerConfirmation_jobId_key" ON "FarmerConfirmation"("jobId");

-- CreateIndex
CREATE INDEX "FarmerConfirmation_createdAt_idx" ON "FarmerConfirmation"("createdAt");

-- CreateIndex
CREATE INDEX "FarmerConfirmation_confirmedAt_idx" ON "FarmerConfirmation"("confirmedAt");

-- CreateIndex
CREATE INDEX "FuelLog_createdAt_idx" ON "FuelLog"("createdAt");

-- CreateIndex
CREATE INDEX "FuelLog_jobId_idx" ON "FuelLog"("jobId");

-- CreateIndex
CREATE INDEX "FuelLog_equipmentId_idx" ON "FuelLog"("equipmentId");

-- CreateIndex
CREATE INDEX "FuelLog_filledAt_idx" ON "FuelLog"("filledAt");

-- CreateIndex
CREATE INDEX "JobStatusHistory_createdAt_idx" ON "JobStatusHistory"("createdAt");

-- CreateIndex
CREATE INDEX "JobStatusHistory_jobId_idx" ON "JobStatusHistory"("jobId");

-- CreateIndex
CREATE INDEX "JobStatusHistory_status_idx" ON "JobStatusHistory"("status");

-- CreateIndex
CREATE INDEX "JobStatusHistory_actorId_idx" ON "JobStatusHistory"("actorId");

-- CreateIndex
CREATE INDEX "MaintenanceRule_createdAt_idx" ON "MaintenanceRule"("createdAt");

-- CreateIndex
CREATE INDEX "MaintenanceRule_typeId_idx" ON "MaintenanceRule"("typeId");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_createdAt_idx" ON "MaintenanceRecord"("createdAt");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_equipmentId_idx" ON "MaintenanceRecord"("equipmentId");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_ruleId_idx" ON "MaintenanceRecord"("ruleId");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_performedAt_idx" ON "MaintenanceRecord"("performedAt");

-- CreateIndex
CREATE INDEX "MaintenanceRecord_status_idx" ON "MaintenanceRecord"("status");

-- CreateIndex
CREATE INDEX "Breakdown_createdAt_idx" ON "Breakdown"("createdAt");

-- CreateIndex
CREATE INDEX "Breakdown_equipmentId_idx" ON "Breakdown"("equipmentId");

-- CreateIndex
CREATE INDEX "Breakdown_jobId_idx" ON "Breakdown"("jobId");

-- CreateIndex
CREATE INDEX "Breakdown_reportedById_idx" ON "Breakdown"("reportedById");

-- CreateIndex
CREATE INDEX "Breakdown_reportedAt_idx" ON "Breakdown"("reportedAt");

-- CreateIndex
CREATE INDEX "Breakdown_expectedAvailableAt_idx" ON "Breakdown"("expectedAvailableAt");

-- CreateIndex
CREATE INDEX "Breakdown_status_idx" ON "Breakdown"("status");

-- CreateIndex
CREATE INDEX "RepairTask_createdAt_idx" ON "RepairTask"("createdAt");

-- CreateIndex
CREATE INDEX "RepairTask_mechanicId_idx" ON "RepairTask"("mechanicId");

-- CreateIndex
CREATE INDEX "RepairTask_breakdownId_idx" ON "RepairTask"("breakdownId");

-- CreateIndex
CREATE INDEX "RepairTask_maintenanceId_idx" ON "RepairTask"("maintenanceId");

-- CreateIndex
CREATE INDEX "RepairTask_status_idx" ON "RepairTask"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SparePart_sku_key" ON "SparePart"("sku");

-- CreateIndex
CREATE INDEX "SparePart_createdAt_idx" ON "SparePart"("createdAt");

-- CreateIndex
CREATE INDEX "SparePart_name_idx" ON "SparePart"("name");

-- CreateIndex
CREATE INDEX "PartCompatibility_createdAt_idx" ON "PartCompatibility"("createdAt");

-- CreateIndex
CREATE INDEX "PartCompatibility_partId_idx" ON "PartCompatibility"("partId");

-- CreateIndex
CREATE INDEX "PartCompatibility_typeId_idx" ON "PartCompatibility"("typeId");

-- CreateIndex
CREATE UNIQUE INDEX "PartCompatibility_partId_typeId_key" ON "PartCompatibility"("partId", "typeId");

-- CreateIndex
CREATE INDEX "StockMovement_createdAt_idx" ON "StockMovement"("createdAt");

-- CreateIndex
CREATE INDEX "StockMovement_partId_idx" ON "StockMovement"("partId");

-- CreateIndex
CREATE INDEX "StockMovement_actorId_idx" ON "StockMovement"("actorId");

-- CreateIndex
CREATE UNIQUE INDEX "RepairPartUsage_movementId_key" ON "RepairPartUsage"("movementId");

-- CreateIndex
CREATE INDEX "RepairPartUsage_createdAt_idx" ON "RepairPartUsage"("createdAt");

-- CreateIndex
CREATE INDEX "RepairPartUsage_taskId_idx" ON "RepairPartUsage"("taskId");

-- CreateIndex
CREATE UNIQUE INDEX "Tool_code_key" ON "Tool"("code");

-- CreateIndex
CREATE INDEX "Tool_createdAt_idx" ON "Tool"("createdAt");

-- CreateIndex
CREATE INDEX "Tool_name_idx" ON "Tool"("name");

-- CreateIndex
CREATE INDEX "Tool_status_idx" ON "Tool"("status");

-- CreateIndex
CREATE INDEX "Tool_serviceId_idx" ON "Tool"("serviceId");

-- CreateIndex
CREATE INDEX "ToolRental_createdAt_idx" ON "ToolRental"("createdAt");

-- CreateIndex
CREATE INDEX "ToolRental_toolId_idx" ON "ToolRental"("toolId");

-- CreateIndex
CREATE INDEX "ToolRental_farmerId_idx" ON "ToolRental"("farmerId");

-- CreateIndex
CREATE INDEX "ToolRental_checkedOutAt_idx" ON "ToolRental"("checkedOutAt");

-- CreateIndex
CREATE INDEX "ToolRental_dueAt_idx" ON "ToolRental"("dueAt");

-- CreateIndex
CREATE INDEX "ToolRental_returnedAt_idx" ON "ToolRental"("returnedAt");

-- CreateIndex
CREATE INDEX "ToolRental_status_idx" ON "ToolRental"("status");

-- CreateIndex
CREATE INDEX "ToolConditionRecord_createdAt_idx" ON "ToolConditionRecord"("createdAt");

-- CreateIndex
CREATE INDEX "ToolConditionRecord_rentalId_idx" ON "ToolConditionRecord"("rentalId");

-- CreateIndex
CREATE UNIQUE INDEX "ToolConditionRecord_rentalId_stage_key" ON "ToolConditionRecord"("rentalId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_rentalId_key" ON "Deposit"("rentalId");

-- CreateIndex
CREATE INDEX "Deposit_createdAt_idx" ON "Deposit"("createdAt");

-- CreateIndex
CREATE INDEX "Deposit_status_idx" ON "Deposit"("status");

-- CreateIndex
CREATE INDEX "DamageAssessment_createdAt_idx" ON "DamageAssessment"("createdAt");

-- CreateIndex
CREATE INDEX "DamageAssessment_rentalId_idx" ON "DamageAssessment"("rentalId");

-- CreateIndex
CREATE UNIQUE INDEX "Refund_depositId_key" ON "Refund"("depositId");

-- CreateIndex
CREATE INDEX "Refund_createdAt_idx" ON "Refund"("createdAt");

-- CreateIndex
CREATE INDEX "Refund_refundedAt_idx" ON "Refund"("refundedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_issueKey_key" ON "Invoice"("issueKey");

-- CreateIndex
CREATE INDEX "Invoice_createdAt_idx" ON "Invoice"("createdAt");

-- CreateIndex
CREATE INDEX "Invoice_farmerId_idx" ON "Invoice"("farmerId");

-- CreateIndex
CREATE INDEX "Invoice_issuedAt_idx" ON "Invoice"("issuedAt");

-- CreateIndex
CREATE INDEX "Invoice_dueAt_idx" ON "Invoice"("dueAt");

-- CreateIndex
CREATE INDEX "Invoice_status_idx" ON "Invoice"("status");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceLine_jobId_key" ON "InvoiceLine"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceLine_rentalId_key" ON "InvoiceLine"("rentalId");

-- CreateIndex
CREATE INDEX "InvoiceLine_createdAt_idx" ON "InvoiceLine"("createdAt");

-- CreateIndex
CREATE INDEX "InvoiceLine_invoiceId_idx" ON "InvoiceLine"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reference_key" ON "Payment"("reference");

-- CreateIndex
CREATE INDEX "Payment_createdAt_idx" ON "Payment"("createdAt");

-- CreateIndex
CREATE INDEX "Payment_farmerId_idx" ON "Payment"("farmerId");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

-- CreateIndex
CREATE INDEX "Payment_paidAt_idx" ON "Payment"("paidAt");

-- CreateIndex
CREATE INDEX "PaymentAllocation_createdAt_idx" ON "PaymentAllocation"("createdAt");

-- CreateIndex
CREATE INDEX "PaymentAllocation_invoiceId_idx" ON "PaymentAllocation"("invoiceId");

-- CreateIndex
CREATE INDEX "PaymentAllocation_paymentId_idx" ON "PaymentAllocation"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentAllocation_invoiceId_paymentId_key" ON "PaymentAllocation"("invoiceId", "paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "CreditArrangement_invoiceId_key" ON "CreditArrangement"("invoiceId");

-- CreateIndex
CREATE INDEX "CreditArrangement_createdAt_idx" ON "CreditArrangement"("createdAt");

-- CreateIndex
CREATE INDEX "CreditArrangement_dueAt_idx" ON "CreditArrangement"("dueAt");

-- CreateIndex
CREATE INDEX "CreditArrangement_status_idx" ON "CreditArrangement"("status");

-- CreateIndex
CREATE INDEX "Expense_createdAt_idx" ON "Expense"("createdAt");

-- CreateIndex
CREATE INDEX "Expense_equipmentId_idx" ON "Expense"("equipmentId");

-- CreateIndex
CREATE INDEX "Expense_incurredAt_idx" ON "Expense"("incurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "OperatorTimesheet_jobId_key" ON "OperatorTimesheet"("jobId");

-- CreateIndex
CREATE INDEX "OperatorTimesheet_createdAt_idx" ON "OperatorTimesheet"("createdAt");

-- CreateIndex
CREATE INDEX "OperatorTimesheet_operatorId_idx" ON "OperatorTimesheet"("operatorId");

-- CreateIndex
CREATE INDEX "OperatorTimesheet_payrollId_idx" ON "OperatorTimesheet"("payrollId");

-- CreateIndex
CREATE INDEX "PayrollRecord_createdAt_idx" ON "PayrollRecord"("createdAt");

-- CreateIndex
CREATE INDEX "PayrollRecord_operatorId_idx" ON "PayrollRecord"("operatorId");

-- CreateIndex
CREATE INDEX "PayrollRecord_startsAt_idx" ON "PayrollRecord"("startsAt");

-- CreateIndex
CREATE INDEX "PayrollRecord_endsAt_idx" ON "PayrollRecord"("endsAt");

-- CreateIndex
CREATE INDEX "PayrollRecord_status_idx" ON "PayrollRecord"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollRecord_operatorId_startsAt_endsAt_key" ON "PayrollRecord"("operatorId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "SubsidyClaim_createdAt_idx" ON "SubsidyClaim"("createdAt");

-- CreateIndex
CREATE INDEX "SubsidyClaim_equipmentId_idx" ON "SubsidyClaim"("equipmentId");

-- CreateIndex
CREATE INDEX "SubsidyClaim_status_idx" ON "SubsidyClaim"("status");

-- CreateIndex
CREATE INDEX "Loan_createdAt_idx" ON "Loan"("createdAt");

-- CreateIndex
CREATE INDEX "Loan_equipmentId_idx" ON "Loan"("equipmentId");

-- CreateIndex
CREATE INDEX "Loan_status_idx" ON "Loan"("status");

-- CreateIndex
CREATE INDEX "LoanInstallment_createdAt_idx" ON "LoanInstallment"("createdAt");

-- CreateIndex
CREATE INDEX "LoanInstallment_loanId_idx" ON "LoanInstallment"("loanId");

-- CreateIndex
CREATE INDEX "LoanInstallment_dueAt_idx" ON "LoanInstallment"("dueAt");

-- CreateIndex
CREATE INDEX "LoanInstallment_paidAt_idx" ON "LoanInstallment"("paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoanInstallment_loanId_dueAt_key" ON "LoanInstallment"("loanId", "dueAt");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_idx" ON "Notification"("userId");

-- CreateIndex
CREATE INDEX "Notification_readAt_idx" ON "Notification"("readAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationTemplate_key_key" ON "NotificationTemplate"("key");

-- CreateIndex
CREATE INDEX "NotificationTemplate_createdAt_idx" ON "NotificationTemplate"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SystemSetting_key_key" ON "SystemSetting"("key");

-- CreateIndex
CREATE INDEX "SystemSetting_createdAt_idx" ON "SystemSetting"("createdAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Farmer" ADD CONSTRAINT "Farmer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Farmer" ADD CONSTRAINT "Farmer_villageId_fkey" FOREIGN KEY ("villageId") REFERENCES "Village"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Village" ADD CONSTRAINT "Village_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LandConversionRule" ADD CONSTRAINT "LandConversionRule_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Field" ADD CONSTRAINT "Field_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Field" ADD CONSTRAINT "Field_villageId_fkey" FOREIGN KEY ("villageId") REFERENCES "Village"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Field" ADD CONSTRAINT "Field_cropId_fkey" FOREIGN KEY ("cropId") REFERENCES "Crop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Field" ADD CONSTRAINT "Field_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Field" ADD CONSTRAINT "Field_conversionId_fkey" FOREIGN KEY ("conversionId") REFERENCES "LandConversionRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerGroupMember" ADD CONSTRAINT "FarmerGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "FarmerGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerGroupMember" ADD CONSTRAINT "FarmerGroupMember_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupRate" ADD CONSTRAINT "GroupRate_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "FarmerGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupRate" ADD CONSTRAINT "GroupRate_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "RentalService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_capturedById_fkey" FOREIGN KEY ("capturedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnquiryAttachment" ADD CONSTRAINT "EnquiryAttachment_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalRate" ADD CONSTRAINT "RentalRate_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "RentalService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "Field"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "RentalService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "FarmerGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingGroup" ADD CONSTRAINT "BookingGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "FarmerGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingGroup" ADD CONSTRAINT "BookingGroup_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingStatusHistory" ADD CONSTRAINT "BookingStatusHistory_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingStatusHistory" ADD CONSTRAINT "BookingStatusHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueEntry" ADD CONSTRAINT "QueueEntry_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAllocation" ADD CONSTRAINT "ResourceAllocation_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAllocation" ADD CONSTRAINT "ResourceAllocation_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAllocation" ADD CONSTRAINT "ResourceAllocation_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAllocation" ADD CONSTRAINT "ResourceAllocation_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operator" ADD CONSTRAINT "Operator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorAvailability" ADD CONSTRAINT "OperatorAvailability_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VillageTravelTime" ADD CONSTRAINT "VillageTravelTime_originId_fkey" FOREIGN KEY ("originId") REFERENCES "Village"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VillageTravelTime" ADD CONSTRAINT "VillageTravelTime_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Village"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RainfallRecord" ADD CONSTRAINT "RainfallRecord_villageId_fkey" FOREIGN KEY ("villageId") REFERENCES "Village"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RainfallRecord" ADD CONSTRAINT "RainfallRecord_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeatherRule" ADD CONSTRAINT "WeatherRule_cropId_fkey" FOREIGN KEY ("cropId") REFERENCES "Crop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RescheduleEvent" ADD CONSTRAINT "RescheduleEvent_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RescheduleEvent" ADD CONSTRAINT "RescheduleEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipment" ADD CONSTRAINT "Equipment_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "EquipmentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentType" ADD CONSTRAINT "EquipmentType_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "RentalService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentCompatibility" ADD CONSTRAINT "EquipmentCompatibility_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentCompatibility" ADD CONSTRAINT "EquipmentCompatibility_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_allocationId_fkey" FOREIGN KEY ("allocationId") REFERENCES "ResourceAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobDowntime" ADD CONSTRAINT "JobDowntime_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPhoto" ADD CONSTRAINT "JobPhoto_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerConfirmation" ADD CONSTRAINT "FarmerConfirmation_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelLog" ADD CONSTRAINT "FuelLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelLog" ADD CONSTRAINT "FuelLog_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobStatusHistory" ADD CONSTRAINT "JobStatusHistory_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobStatusHistory" ADD CONSTRAINT "JobStatusHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRule" ADD CONSTRAINT "MaintenanceRule_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "EquipmentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "MaintenanceRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Breakdown" ADD CONSTRAINT "Breakdown_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Breakdown" ADD CONSTRAINT "Breakdown_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Breakdown" ADD CONSTRAINT "Breakdown_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTask" ADD CONSTRAINT "RepairTask_mechanicId_fkey" FOREIGN KEY ("mechanicId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTask" ADD CONSTRAINT "RepairTask_breakdownId_fkey" FOREIGN KEY ("breakdownId") REFERENCES "Breakdown"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairTask" ADD CONSTRAINT "RepairTask_maintenanceId_fkey" FOREIGN KEY ("maintenanceId") REFERENCES "MaintenanceRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartCompatibility" ADD CONSTRAINT "PartCompatibility_partId_fkey" FOREIGN KEY ("partId") REFERENCES "SparePart"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartCompatibility" ADD CONSTRAINT "PartCompatibility_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "EquipmentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_partId_fkey" FOREIGN KEY ("partId") REFERENCES "SparePart"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairPartUsage" ADD CONSTRAINT "RepairPartUsage_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "RepairTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepairPartUsage" ADD CONSTRAINT "RepairPartUsage_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "StockMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tool" ADD CONSTRAINT "Tool_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "RentalService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolRental" ADD CONSTRAINT "ToolRental_toolId_fkey" FOREIGN KEY ("toolId") REFERENCES "Tool"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolRental" ADD CONSTRAINT "ToolRental_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolConditionRecord" ADD CONSTRAINT "ToolConditionRecord_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "ToolRental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "ToolRental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DamageAssessment" ADD CONSTRAINT "DamageAssessment_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "ToolRental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "Deposit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "ToolRental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditArrangement" ADD CONSTRAINT "CreditArrangement_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorTimesheet" ADD CONSTRAINT "OperatorTimesheet_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorTimesheet" ADD CONSTRAINT "OperatorTimesheet_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperatorTimesheet" ADD CONSTRAINT "OperatorTimesheet_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "PayrollRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollRecord" ADD CONSTRAINT "PayrollRecord_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubsidyClaim" ADD CONSTRAINT "SubsidyClaim_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanInstallment" ADD CONSTRAINT "LoanInstallment_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
