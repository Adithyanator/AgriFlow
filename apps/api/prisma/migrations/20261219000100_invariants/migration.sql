BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "ResourceAllocation" ADD CONSTRAINT valid_slot CHECK (
  "scheduledEnd" > "scheduledStart" AND "equipmentId" IS DISTINCT FROM "attachmentId"
);
CREATE UNIQUE INDEX one_active_allocation ON "ResourceAllocation" ("bookingId") WHERE status='ACTIVE';

-- One exclusion index covers machines even if they switch between primary and attachment.
CREATE TABLE allocation_slot (
  allocation_id uuid NOT NULL REFERENCES "ResourceAllocation"(id) ON DELETE CASCADE,
  kind text NOT NULL,
  resource_id uuid NOT NULL,
  during tstzrange NOT NULL,
  PRIMARY KEY (allocation_id, kind, resource_id),
  CONSTRAINT no_overlap EXCLUDE USING gist (kind WITH =, resource_id WITH =, during WITH &&)
);
CREATE FUNCTION sync_slots() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM allocation_slot WHERE allocation_id=NEW.id;
  IF NEW.status='ACTIVE' THEN
    INSERT INTO allocation_slot
      SELECT NEW.id, kind, resource_id, tstzrange(NEW."scheduledStart",NEW."scheduledEnd",'[)')
      FROM (VALUES ('equipment',NEW."equipmentId"),('equipment',NEW."attachmentId"),('operator',NEW."operatorId")) resources(kind,resource_id)
      WHERE resource_id IS NOT NULL ORDER BY kind, resource_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER maintain_slots AFTER INSERT OR UPDATE ON "ResourceAllocation"
FOR EACH ROW EXECUTE FUNCTION sync_slots();
ALTER TABLE "RepairTask" ADD CONSTRAINT one_cause CHECK (num_nonnulls("breakdownId","maintenanceId")=1);
ALTER TABLE "Payment" ADD CONSTRAINT positive_receipt CHECK (amount>0);
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT positive_allocation CHECK (amount>0);
ALTER TABLE "RainfallRecord" ADD CONSTRAINT positive_rain CHECK (millimeters>=0);
ALTER TABLE "InvoiceLine" ADD CONSTRAINT single_source CHECK (num_nonnulls("jobId","rentalId")<=1 AND quantity>0 AND "unitPrice">=0);
CREATE UNIQUE INDEX one_open_rental ON "ToolRental" ("toolId") WHERE status IN ('ACTIVE','OVERDUE');
COMMIT;
