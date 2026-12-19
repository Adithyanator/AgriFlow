import { useQuery } from "@tanstack/react-query";
import { useAccount } from "@/features/auth/hooks";
import type { Filters } from "@/lib/api";
import type { FeaturePage } from "./types";
import { fetchRecords } from "./api";
export function useRecords(page: FeaturePage, filters: Filters, id?: string) {
  const account = useAccount();
  return useQuery({
    queryKey: ["records", account.id, page.resource, filters, id],
    queryFn: () => fetchRecords(page.resource, filters, id),
    enabled: !page.form && page.resource !== "reports",
  });
}
