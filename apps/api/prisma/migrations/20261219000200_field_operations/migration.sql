-- AlterTable
ALTER TABLE "Farmer" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "address" TEXT,
ADD COLUMN     "alternatePhone" TEXT,
ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'hi',
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "Field" ADD COLUMN     "acresPerUnit" DECIMAL(16,4),
ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "areaInAcres" DECIMAL(16,4),
ADD COLUMN     "landmark" TEXT,
ADD COLUMN     "latitude" DECIMAL(10,7),
ADD COLUMN     "longitude" DECIMAL(10,7),
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "FarmerGroup" ADD COLUMN     "contactNumber" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "representativeId" UUID,
ADD COLUMN     "villageId" UUID;

-- AlterTable
ALTER TABLE "GroupRate" ADD COLUMN     "validUntil" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "Enquiry" ADD COLUMN     "assignedStaffId" UUID,
ADD COLUMN     "callbackRequired" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cropId" UUID,
ADD COLUMN     "fieldId" UUID,
ADD COLUMN     "followUpAcceptedAt" TIMESTAMPTZ(3),
ADD COLUMN     "originalArea" DECIMAL(16,4),
ADD COLUMN     "originalUnit" "LandUnit",
ADD COLUMN     "requestedDate" TIMESTAMPTZ(3),
ADD COLUMN     "serviceId" UUID,
ADD COLUMN     "sourceJobId" UUID,
ADD COLUMN     "villageId" UUID;

-- AlterTable
ALTER TABLE "RentalService" ADD COLUMN     "followUpServiceId" UUID;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "billableHours" DECIMAL(16,4),
ADD COLUMN     "completedAt" TIMESTAMPTZ(3),
ADD COLUMN     "meteredHours" DECIMAL(16,4),
ADD COLUMN     "nonBillableEngineHours" DECIMAL(16,4),
ADD COLUMN     "operatorWorkingHours" DECIMAL(16,4),
ADD COLUMN     "usageRecordedAt" TIMESTAMPTZ(3),
ADD COLUMN     "verifiedUsage" JSONB;

-- AlterTable
ALTER TABLE "JobDowntime" ADD COLUMN     "approvalReason" TEXT,
ADD COLUMN     "approvedAt" TIMESTAMPTZ(3),
ADD COLUMN     "approvedById" UUID,
ADD COLUMN     "approvedEngineHours" DECIMAL(16,4) NOT NULL DEFAULT 0,
ADD COLUMN     "engineRunning" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "FarmerConfirmation" ADD COLUMN     "acknowledgement" TEXT,
ADD COLUMN     "disputeReason" TEXT,
ADD COLUMN     "farmerId" UUID,
ADD COLUMN     "resolutionReason" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMPTZ(3),
ADD COLUMN     "resolvedById" UUID,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'CONFIRMED';

-- AlterTable
ALTER TABLE "FuelLog" ADD COLUMN     "idempotencyKey" UUID,
ADD COLUMN     "meterReading" DECIMAL(16,4),
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "operatorId" UUID,
ADD COLUMN     "pricePerLiter" DECIMAL(16,2),
ADD COLUMN     "receiptKey" TEXT,
ALTER COLUMN "jobId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Enquiry_sourceJobId_key" ON "Enquiry"("sourceJobId");

-- CreateIndex
CREATE UNIQUE INDEX "FuelLog_idempotencyKey_key" ON "FuelLog"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "FarmerGroup" ADD CONSTRAINT "FarmerGroup_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerGroup" ADD CONSTRAINT "FarmerGroup_villageId_fkey" FOREIGN KEY ("villageId") REFERENCES "Village"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_sourceJobId_fkey" FOREIGN KEY ("sourceJobId") REFERENCES "Job"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_cropId_fkey" FOREIGN KEY ("cropId") REFERENCES "Crop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "Field"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "RentalService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_villageId_fkey" FOREIGN KEY ("villageId") REFERENCES "Village"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalService" ADD CONSTRAINT "RentalService_followUpServiceId_fkey" FOREIGN KEY ("followUpServiceId") REFERENCES "RentalService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobDowntime" ADD CONSTRAINT "JobDowntime_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerConfirmation" ADD CONSTRAINT "FarmerConfirmation_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarmerConfirmation" ADD CONSTRAINT "FarmerConfirmation_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "Farmer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelLog" ADD CONSTRAINT "FuelLog_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "Operator"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Preserve existing field inputs. Missing legacy rules stay null and must be reviewed.
UPDATE "Field" SET "acresPerUnit" = 1, "areaInAcres" = area WHERE unit = 'ACRE';
UPDATE "Field" f SET "acresPerUnit" = r."acresPerUnit", "areaInAcres" = ROUND(f.area * r."acresPerUnit", 4)
FROM "LandConversionRule" r WHERE f."conversionId" = r.id AND f.unit <> 'ACRE';
UPDATE "FuelLog" f SET "operatorId" = a."operatorId" FROM "Job" j JOIN "ResourceAllocation" a ON a.id = j."allocationId" WHERE f."jobId" = j.id;
ALTER TABLE "Field" ADD CONSTRAINT field_positive_area CHECK (area > 0 AND ("areaInAcres" IS NULL OR "areaInAcres" > 0));
ALTER TABLE "JobDowntime" ADD CONSTRAINT downtime_valid_adjustment CHECK ("approvedEngineHours" >= 0 AND ("engineRunning" OR "approvedEngineHours" = 0));
ALTER TABLE "FarmerConfirmation" ADD CONSTRAINT confirmation_status CHECK (status IN ('CONFIRMED', 'DISPUTED', 'RESOLVED'));
ALTER TABLE "FuelLog" ADD CONSTRAINT fuel_valid_quantity CHECK (liters > 0 AND cost >= 0 AND ("pricePerLiter" IS NULL OR "pricePerLiter" >= 0));
