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
