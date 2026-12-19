import type { z } from "zod";
import type { Role } from "../constants/index.ts";
import type {
  bookingInput,
  allocationInput,
  completedJob,
  unavailable,
  listSchema,
  loginSchema,
  enquirySchema,
  rainfallSchema,
} from "../schemas/index.ts";
export type BookingInput = z.infer<typeof bookingInput>;
export type AllocationInput = z.infer<typeof allocationInput>;
export type CompletedJob = z.infer<typeof completedJob>;
export type Unavailable = z.infer<typeof unavailable>;
export type ListQuery = z.infer<typeof listSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type EnquiryInput = z.infer<typeof enquirySchema>;
export type RainfallInput = z.infer<typeof rainfallSchema>;
export type Account = { id: string; name: string; email: string; role: Role };
export type Row = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  values: Record<string, string>;
};
export type Meta = {
  page?: number;
  total?: number;
  limit?: number;
  statuses?: string[];
};
export type ResponseBody<T> =
  | { success: true; data: T; meta: Meta }
  | {
      success: false;
      error: { code: string; message: string; details: unknown[] };
    };
