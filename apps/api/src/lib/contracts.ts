import type { Prisma } from "@prisma/client";
import type {
  BookingInput,
  AllocationInput,
  CompletedJob,
  Unavailable,
} from "@agriflow/shared";
// These synchronous handoffs share the caller's transaction and never start their own.
export interface BookingIntake {
  create(
    input: BookingInput,
    tx: Prisma.TransactionClient,
  ): Promise<{ bookingId: string }>;
}
export interface JobAssignment {
  assign(
    input: AllocationInput,
    tx: Prisma.TransactionClient,
  ): Promise<{ jobId: string }>;
}
export interface VerifiedUsage {
  record(input: CompletedJob, tx: Prisma.TransactionClient): Promise<void>;
}
export interface AllocationDisruption {
  invalidate(
    input: Unavailable,
    tx: Prisma.TransactionClient,
  ): Promise<{ bookingIds: string[] }>;
}

// Completion and disruption adapters are bound by the owning modules at startup.
export interface BookingCompletion {
  complete(
    bookingId: string,
    actorId: string,
    tx: Prisma.TransactionClient,
  ): Promise<void>;
}
export interface BreakdownReporting {
  create(
    input: {
      jobId: string;
      equipmentId: string;
      operatorId: string;
      reportedById: string;
      reason: string;
      severity: "LOW" | "MEDIUM" | "HIGH";
      reportedAt: string;
      location: string;
    },
    tx: Prisma.TransactionClient,
  ): Promise<{ breakdownId: string }>;
}
