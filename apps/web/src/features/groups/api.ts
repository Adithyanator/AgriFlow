import { records, type Filters } from "@/lib/api";
import type { FeaturePage } from "./types";
export const fetchRecords = (
  resource: FeaturePage["resource"],
  filters: Filters,
  id?: string,
) => records(resource, filters, id);
