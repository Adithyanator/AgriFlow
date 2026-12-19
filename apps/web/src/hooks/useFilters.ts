import { useState } from "react";
import { defaults, type Filters } from "@/lib/api";
export function useFilters(status = "") {
  const [filters, set] = useState({ ...defaults, status });
  function update(change: Partial<Filters>) {
    set((previous) => ({ ...previous, page: 1, ...change }));
  }
  return { filters, update };
}
