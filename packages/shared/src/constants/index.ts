export const Role = {
  OWNER: "OWNER",
  DISPATCHER: "DISPATCHER",
  OPERATOR: "OPERATOR",
  MECHANIC: "MECHANIC",
  FARMER: "FARMER",
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const BookingStatus = {
  REQUESTED: "REQUESTED",
  QUEUED: "QUEUED",
  SCHEDULED: "SCHEDULED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  RESCHEDULE_REQUIRED: "RESCHEDULE_REQUIRED",
  CANCELLED: "CANCELLED",
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];

export const JobStatus = {
  ASSIGNED: "ASSIGNED",
  IN_PROGRESS: "IN_PROGRESS",
  PAUSED: "PAUSED",
  AWAITING_CONFIRMATION: "AWAITING_CONFIRMATION",
  COMPLETED: "COMPLETED",
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const EquipmentStatus = {
  AVAILABLE: "AVAILABLE",
  RESERVED: "RESERVED",
  IN_USE: "IN_USE",
  MAINTENANCE: "MAINTENANCE",
  BREAKDOWN: "BREAKDOWN",
  RETIRED: "RETIRED",
} as const;
export type EquipmentStatus =
  (typeof EquipmentStatus)[keyof typeof EquipmentStatus];

export const ToolRentalStatus = {
  ACTIVE: "ACTIVE",
  OVERDUE: "OVERDUE",
  RETURNED: "RETURNED",
  SETTLED: "SETTLED",
} as const;
export type ToolRentalStatus =
  (typeof ToolRentalStatus)[keyof typeof ToolRentalStatus];

export const InvoiceStatus = {
  DRAFT: "DRAFT",
  ISSUED: "ISSUED",
  PARTIALLY_PAID: "PARTIALLY_PAID",
  PAID: "PAID",
  VOID: "VOID",
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export const BreakdownStatus = {
  REPORTED: "REPORTED",
  ASSIGNED: "ASSIGNED",
  IN_REPAIR: "IN_REPAIR",
  RESOLVED: "RESOLVED",
} as const;
export type BreakdownStatus =
  (typeof BreakdownStatus)[keyof typeof BreakdownStatus];

export const SubsidyStatus = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  UNDER_REVIEW: "UNDER_REVIEW",
  APPROVED: "APPROVED",
  RECEIVED: "RECEIVED",
  REJECTED: "REJECTED",
} as const;
export type SubsidyStatus = (typeof SubsidyStatus)[keyof typeof SubsidyStatus];

export const EnquirySource = {
  CALL: "CALL",
  MISSED_CALL: "MISSED_CALL",
  WHATSAPP_VOICE: "WHATSAPP_VOICE",
} as const;
export type EnquirySource = (typeof EnquirySource)[keyof typeof EnquirySource];

export const EnquiryStatus = {
  PENDING: "PENDING",
  PROCESSED: "PROCESSED",
} as const;
export type EnquiryStatus = (typeof EnquiryStatus)[keyof typeof EnquiryStatus];

export const LandUnit = {
  ACRE: "ACRE",
  BIGHA: "BIGHA",
  HECTARE: "HECTARE",
} as const;
export type LandUnit = (typeof LandUnit)[keyof typeof LandUnit];

export const RateUnit = { HOUR: "HOUR", ACRE: "ACRE", DAY: "DAY" } as const;
export type RateUnit = (typeof RateUnit)[keyof typeof RateUnit];

export const TaskStatus = {
  OPEN: "OPEN",
  ASSIGNED: "ASSIGNED",
  IN_PROGRESS: "IN_PROGRESS",
  DONE: "DONE",
} as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

export const PaymentMethod = { CASH: "CASH", UPI: "UPI" } as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  PENDING: "PENDING",
  POSTED: "POSTED",
  FAILED: "FAILED",
  REVERSED: "REVERSED",
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const ToolStatus = {
  AVAILABLE: "AVAILABLE",
  RENTED: "RENTED",
  REPAIR: "REPAIR",
  RETIRED: "RETIRED",
} as const;
export type ToolStatus = (typeof ToolStatus)[keyof typeof ToolStatus];

export const DepositStatus = {
  HELD: "HELD",
  REFUNDED: "REFUNDED",
  WITHHELD: "WITHHELD",
} as const;
export type DepositStatus = (typeof DepositStatus)[keyof typeof DepositStatus];

export const ConditionStage = { OUT: "OUT", RETURN: "RETURN" } as const;
export type ConditionStage =
  (typeof ConditionStage)[keyof typeof ConditionStage];

export const WageStatus = {
  DRAFT: "DRAFT",
  APPROVED: "APPROVED",
  PAID: "PAID",
} as const;
export type WageStatus = (typeof WageStatus)[keyof typeof WageStatus];

export const LoanStatus = { ACTIVE: "ACTIVE", CLOSED: "CLOSED" } as const;
export type LoanStatus = (typeof LoanStatus)[keyof typeof LoanStatus];

export const MovementType = {
  RECEIPT: "RECEIPT",
  CONSUMPTION: "CONSUMPTION",
  CORRECTION: "CORRECTION",
} as const;
export type MovementType = (typeof MovementType)[keyof typeof MovementType];

export const AllocationStatus = {
  ACTIVE: "ACTIVE",
  RELEASED: "RELEASED",
} as const;
export type AllocationStatus =
  (typeof AllocationStatus)[keyof typeof AllocationStatus];

export const CreditStatus = { OPEN: "OPEN", CLOSED: "CLOSED" } as const;
export type CreditStatus = (typeof CreditStatus)[keyof typeof CreditStatus];

export const ClaimType = { HARVESTER: "HARVESTER", OTHER: "OTHER" } as const;
export type ClaimType = (typeof ClaimType)[keyof typeof ClaimType];
