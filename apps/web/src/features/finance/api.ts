import { api, records, type Filters } from "@/lib/api";
import type {
  Bill,
  BillFilters,
  Summary,
  BillDetail,
  FeaturePage,
} from "./types";
export const fetchRecords = (
  resource: FeaturePage["resource"],
  filters: Filters,
  id?: string,
) => records(resource, filters, id);
function query(filters: Omit<BillFilters, "page">) {
  const p = new URLSearchParams({ q: filters.q, status: filters.status });
  if (filters.from) p.set("from", filters.from);
  if (filters.to) p.set("to", filters.to);
  if (filters.overdue) p.set("overdue", "true");
  return p;
}
export const fetchBills = (filters: BillFilters) => {
  const p = query(filters);
  p.set("page", String(filters.page));
  p.set("limit", "10");
  return api<Bill[]>("invoices?" + p);
};
export const fetchSummary = (filters: Omit<BillFilters, "page">) =>
  api<Summary>("invoices/summary?" + query(filters));
export const fetchBill = (id: string) =>
  api<BillDetail>("invoices/" + encodeURIComponent(id));
export const voidBill = (id: string, reason: string) =>
  api<{ id: string; status: "VOID" }>(
    "invoices/" + encodeURIComponent(id) + "/void",
    { reason },
  );
