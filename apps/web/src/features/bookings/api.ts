import { api, records, type Filters } from "@/lib/api";
import type { QueueScoreBreakdown } from "@agriflow/shared";
import type { FeaturePage } from "./types";

export const fetchRecords = (
  resource: FeaturePage["resource"],
  filters: Filters,
  id?: string,
) => records(resource, filters, id);

export type BookingOptions = {
  farmers: Array<{
    id: string;
    name: string;
    phone: string;
    village: string;
    groupIds: string[];
    fields: Array<{
      id: string;
      name: string;
      crop: string;
      village: string;
      area: string;
      unit: string;
    }>;
  }>;
  services: Array<{
    id: string;
    name: string;
    unit: string;
    rate: string | null;
  }>;
  groups: Array<{
    id: string;
    name: string;
    memberIds: string[];
    rates: Array<{ serviceId: string; rate: string; unit: string }>;
  }>;
  enquiries: Array<{
    id: string;
    contactName: string;
    phone: string;
    farmerId: string | null;
    source: string;
    notes: string | null;
  }>;
};

export type BookingDetail = {
  id: string;
  status: string;
  requestedDate: string;
  estimatedArea: string;
  estimatedDuration: string;
  appliedRentalRate: string | null;
  reason: string | null;
  createdAt: string;
  farmer: { id: string; name: string; phone: string };
  field: {
    id: string;
    name: string;
    area: string;
    unit: string;
    village: string;
    district: string;
    crop: string;
    season: string;
    rainThresholdMm: string | null;
  };
  service: { id: string; name: string; unit: string };
  group: { id: string; name: string; batchId: string | null } | null;
  enquiry: {
    id: string;
    source: string;
    notes: string | null;
    receivedAt: string;
  } | null;
  queue: {
    id: string;
    requestedAt: string;
    urgency: number;
    weatherReady: boolean;
    priority: number;
    overrideReason: string | null;
    breakdown: QueueScoreBreakdown | null;
  } | null;
  allocations: Array<{
    id: string;
    status: string;
    machineName: string;
    attachmentName: string | null;
    operatorName: string;
    scheduledStart: string;
    scheduledEnd: string;
    jobId: string | null;
    jobStatus: string | null;
  }>;
  statusHistory: Array<{
    id: string;
    status: string;
    reason: string | null;
    actor: string;
    role: string;
    createdAt: string;
  }>;
  rescheduleHistory: Array<{
    id: string;
    previousStart: string;
    newStart: string | null;
    reason: string;
    actor: string;
    createdAt: string;
  }>;
  notes: Array<{ id: string; note: string; actor: string; createdAt: string }>;
};

export type QueueDashboardData = {
  weights: {
    waiting: number;
    urgency: number;
    timeWindow: number;
    waitCapDays: number;
    starvationBoostDays: number;
  };
  items: Array<{
    id: string;
    bookingId: string;
    farmerName: string;
    village: string;
    field: string;
    crop: string;
    service: string;
    status: string;
    requestedAt: string;
    requestedDate: string;
    urgency: number;
    weatherReady: boolean;
    priority: number;
    overrideReason: string | null;
    eligible: boolean;
    eligibilityReason: string;
    rescheduled: boolean;
    position: number;
    breakdown: QueueScoreBreakdown;
  }>;
  overrideHistory: Array<{
    id: string;
    queueEntryId: string;
    actor: string;
    reason: string | null;
    payload: {
      farmer?: string;
      previousPriority?: number;
      newPriority?: number;
    } | null;
    createdAt: string;
  }>;
};

export async function fetchBookingOptions() {
  return (await api<BookingOptions>("bookings/options")).data;
}

export async function fetchBookingDetail(bookingId: string) {
  return (await api<BookingDetail>(`bookings/${bookingId}/details`)).data;
}

export async function fetchQueueDashboard() {
  return (await api<QueueDashboardData>("queue/dashboard")).data;
}
