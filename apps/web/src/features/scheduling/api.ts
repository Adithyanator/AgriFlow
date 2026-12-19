import { api, records, type Filters } from "@/lib/api";
import type { ScheduleRecommendation } from "@agriflow/shared";
import type { FeaturePage } from "./types";

export const fetchRecords = (
  resource: FeaturePage["resource"],
  filters: Filters,
  id?: string,
) => records(resource, filters, id);

export type ScheduleBoard = {
  allocations: Array<{
    id: string;
    bookingId: string;
    status: string;
    machineId: string;
    machineName: string;
    attachmentId: string | null;
    attachmentName: string | null;
    operatorId: string;
    operatorName: string;
    farmerName: string;
    fieldName: string;
    villageName: string;
    serviceName: string;
    cropName: string;
    scheduledStart: string;
    scheduledEnd: string;
    jobId: string | null;
    jobStatus: string | null;
  }>;
  machines: Array<{
    id: string;
    name: string;
    registration: string;
    type: string;
    serviceId: string | null;
    status: string;
    engineHours: string;
    compatibleAttachmentIds: string[];
  }>;
  attachments: Array<{
    id: string;
    name: string;
    registration: string;
    type: string;
    status: string;
  }>;
  operators: Array<{
    id: string;
    userId: string;
    name: string;
    email: string;
    active: boolean;
    hourlyWage: string;
    activeAllocations: number;
  }>;
  availability: Array<{
    id: string;
    operatorId: string;
    operatorName: string;
    startsAt: string;
    endsAt: string;
    available: boolean;
  }>;
  travelTimes: Array<{
    id: string;
    origin: string;
    destination: string;
    minutes: number;
  }>;
  pendingBookings: Array<{
    id: string;
    farmerName: string;
    fieldName: string;
    villageName: string;
    serviceId: string;
    serviceName: string;
    status: string;
    requestedDate: string;
    estimatedDuration: string;
    priority: number;
    weatherReady: boolean;
  }>;
  conflictWarnings: Array<{ allocationId: string; message: string }>;
  rescheduleEvents: Array<{
    id: string;
    bookingId: string;
    farmerName: string;
    previousStart: string;
    newStart: string | null;
    reason: string;
    actor: string;
    createdAt: string;
  }>;
};

export type DisruptionsOverview = {
  breakdowns: Array<{
    id: string;
    equipmentId: string;
    equipmentName: string;
    equipmentStatus: string;
    reason: string;
    status: string;
    reportedBy: string;
    reportedAt: string;
    expectedAvailableAt: string | null;
    mechanic: string | null;
  }>;
  operatorBlocks: Array<{
    id: string;
    operatorId: string;
    operatorName: string;
    startsAt: string;
    endsAt: string;
  }>;
  affectedBookings: Array<{
    id: string;
    farmerName: string;
    village: string;
    service: string;
    crop: string;
    requestedDate: string;
    reason: string | null;
    preservedRequestedAt: string;
    priority: number;
  }>;
  reschedules: Array<{
    id: string;
    bookingId: string;
    farmerName: string;
    previousStart: string;
    newStart: string | null;
    reason: string;
    actor: string;
    createdAt: string;
  }>;
  equipment: Array<{ id: string; name: string; status: string }>;
};

export async function fetchScheduleBoard() {
  return (await api<ScheduleBoard>("schedule/board")).data;
}

export async function runSmartRecommendations(bookingIds?: string[]) {
  return (
    await api<{
      recommendations: ScheduleRecommendation[];
      skipped: Array<{ bookingId: string; farmerName: string; reason: string }>;
    }>("schedule/recommend", { bookingIds, maxPerBooking: 3 })
  ).data;
}

export async function fetchDisruptions() {
  return (await api<DisruptionsOverview>("schedule/disruptions")).data;
}
