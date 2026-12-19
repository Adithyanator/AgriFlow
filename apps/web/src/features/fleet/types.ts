import type { PageSpec } from "@/config/pages";
import type { EquipmentStatus, RateUnit, Row } from "@agriflow/shared";
export type FeaturePage = PageSpec & { resource: "equipment" };
export type Rate = { amount: string; unit: Extract<RateUnit, "HOUR" | "ACRE"> };
export type AssetRef = {
  id: string;
  name: string;
  code: string;
  isAttachment: boolean;
  status: EquipmentStatus;
};
export type Equipment = Row &
  AssetRef & {
    updatedAt: string;
    registration: string;
    typeId: string;
    typeName: string;
    serviceId: string | null;
    specifications: string;
    engineHours: string | null;
    rate?: Rate | null;
    rateSource?: "EQUIPMENT" | "SERVICE" | null;
    compatible: AssetRef[];
    configuredIntervalHours: string | null;
    configuredLastServiceHours: string | null;
    maintenance: {
      state:
        | "NOT_APPLICABLE"
        | "UNCONFIGURED"
        | "HEALTHY"
        | "DUE_SOON"
        | "DUE"
        | "OVERDUE";
      intervalHours: string | null;
      lastServiceHours: string | null;
      dueHours: string | null;
      hoursSinceService: string | null;
      remainingHours: string | null;
      overdueHours: string | null;
    };
  };
export type Summary = {
  total: number;
  available: number;
  assigned: number;
  unavailable: number;
  retired: number;
};
export type Catalog = {
  types: {
    id: string;
    name: string;
    serviceId: string | null;
    rate?: Rate | null;
  }[];
  services: { id: string; name: string; unit: RateUnit }[];
  assets: AssetRef[];
};
export type FleetFilters = {
  page: number;
  q: string;
  typeId: string;
  status: string;
  kind: string;
};
export type AvailabilityWindow = {
  equipmentId: string;
  attachmentId?: string;
  start: string;
  end: string;
};
export type Availability = {
  available: boolean;
  reasons: string[];
  start: string;
  end: string;
};
export type EquipmentWrite = {
  name: string;
  specifications: string;
  rate: Rate | null;
  engineHours: string | null;
  intervalHours: string | null;
  lastServiceHours: string | null;
  compatibleIds: string[];
};
export type EquipmentCreate = EquipmentWrite & {
  code: string;
  registration: string;
  isAttachment: boolean;
  typeId: string;
};
export type EquipmentEdit = EquipmentWrite & { updatedAt: string };
