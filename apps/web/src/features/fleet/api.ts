import { api } from "@/lib/api";
import type { EquipmentStatus } from "@agriflow/shared";
import type {
  Equipment,
  Availability,
  AvailabilityWindow,
  Catalog,
  EquipmentCreate,
  EquipmentEdit,
  FleetFilters,
  Summary,
} from "./types";

export function getList(filters: FleetFilters) {
  const params = new URLSearchParams({
    page: String(filters.page),
    limit: "10",
    q: filters.q,
    status: filters.status,
  });
  if (filters.typeId) params.set("typeId", filters.typeId);
  if (filters.kind) params.set("isAttachment", filters.kind);
  return api<Equipment[]>("equipment?" + params);
}
export const getEquipment = (id: string) =>
  api<Equipment>("equipment/" + encodeURIComponent(id));
export function checkAvailability(input: AvailabilityWindow) {
  const { equipmentId, attachmentId, start, end } = input;
  const params = new URLSearchParams({ equipmentId, start, end });
  if (attachmentId) params.set("attachmentId", attachmentId);
  return api<Availability>("equipment/availability?" + params);
}
export const getSummary = () => api<Summary>("equipment/summary");
export const getCatalog = () => api<Catalog>("equipment/types");
export const addEquipment = (body: EquipmentCreate) =>
  api<Equipment>("equipment", body);
export const addType = (body: { name: string; serviceId?: string }) =>
  api<{ id: string }>("equipment/types", body);
export const updateStatus = (
  id: string,
  body: {
    updatedAt: string;
    status: Extract<EquipmentStatus, "AVAILABLE" | "BREAKDOWN" | "MAINTENANCE">;
    verified: boolean;
    reason: string;
  },
) => api<Equipment>("equipment/" + encodeURIComponent(id) + "/status", body);
export const retireEquipment = (
  id: string,
  updatedAt: string,
  reason: string,
) =>
  api<Equipment>("equipment/" + encodeURIComponent(id) + "/retire", {
    updatedAt,
    reason,
  });

export const editEquipment = (id: string, body: EquipmentEdit) =>
  api<Equipment>("equipment/" + encodeURIComponent(id), body, "PATCH");
