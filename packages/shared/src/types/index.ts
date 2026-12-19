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
  createUserSchema,
  updateUserSchema,
  createBookingSchema,
  createGroupBookingSchema,
  updateBookingSchema,
  queueOverrideSchema,
  operatorAvailabilitySchema,
  operatorUnavailabilitySchema,
  breakdownDisruptionSchema,
  jobCompletedEventSchema,
  weatherRescheduleSchema,
  weatherRuleSchema,
  updateSettingSchema,
} from "../schemas/index.ts";
export type BookingInput = z.infer<typeof bookingInput>;
export type AllocationInput = z.infer<typeof allocationInput>;
export type CompletedJob = z.infer<typeof completedJob>;
export type Unavailable = z.infer<typeof unavailable>;
export type ListQuery = z.infer<typeof listSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type EnquiryInput = z.infer<typeof enquirySchema>;
export type RainfallInput = z.infer<typeof rainfallSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type CreateGroupBookingInput = z.infer<typeof createGroupBookingSchema>;
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
export type QueueOverrideInput = z.infer<typeof queueOverrideSchema>;
export type OperatorAvailabilityInput = z.infer<
  typeof operatorAvailabilitySchema
>;
export type OperatorUnavailabilityInput = z.infer<
  typeof operatorUnavailabilitySchema
>;
export type BreakdownDisruptionInput = z.infer<
  typeof breakdownDisruptionSchema
>;
export type JobCompletedEventInput = z.infer<typeof jobCompletedEventSchema>;
export type WeatherRescheduleInput = z.infer<typeof weatherRescheduleSchema>;
export type WeatherRuleInput = z.infer<typeof weatherRuleSchema>;
export type UpdateSettingInput = z.infer<typeof updateSettingSchema>;
export type QueueScoreBreakdown = {
  waitingScore: number;
  urgencyScore: number;
  timeWindowScore: number;
  combinedScore: number;
  finalPriority: number;
  waitingDays: number;
  starvationProtected: boolean;
  overridden: boolean;
  weights: {
    waiting: number;
    urgency: number;
    timeWindow: number;
  };
  explanation: string[];
};
export type ScheduleRecommendation = {
  bookingId: string;
  farmerName: string;
  fieldName: string;
  villageName: string;
  serviceName: string;
  priorityScore: number;
  queuePosition: number | null;
  machineId: string;
  machineName: string;
  attachmentId: string | null;
  attachmentName: string | null;
  operatorId: string;
  operatorName: string;
  scheduledStart: string;
  scheduledEnd: string;
  travelBufferMinutes: number;
  score: number;
  reasons: string[];
  alternatives: Array<{
    machineId: string;
    machineName: string;
    attachmentId: string | null;
    attachmentName: string | null;
    operatorId: string;
    operatorName: string;
    scheduledStart: string;
    scheduledEnd: string;
    travelBufferMinutes: number;
    score: number;
    note: string;
  }>;
};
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
