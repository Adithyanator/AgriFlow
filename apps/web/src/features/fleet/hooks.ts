import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/features/auth/hooks";
import { toast } from "sonner";
import { getEquipment, getList, getSummary, getCatalog } from "./api";
import type { FleetFilters } from "./types";

function useFleetKey() {
  const { id, role } = useAccount();
  return ["fleet", id, role] as const;
}
export function useEquipment(id: string) {
  return useQuery({
    queryKey: [...useFleetKey(), "asset", id],
    queryFn: () => getEquipment(id),
  });
}
export function useCatalog() {
  return useQuery({
    queryKey: [...useFleetKey(), "catalog"],
    queryFn: getCatalog,
  });
}
export function useFleet(filters: FleetFilters) {
  const key = useFleetKey();
  const list = useQuery({
    queryKey: [...key, "list", filters],
    queryFn: () => getList(filters),
  });
  const summary = useQuery({
    queryKey: [...key, "summary"],
    queryFn: getSummary,
  });
  const catalog = useCatalog();
  return { list, summary, catalog };
}
export function useRefreshFleet() {
  const cache = useQueryClient();
  return () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: ["fleet"] }),
      cache.invalidateQueries({ queryKey: ["schedule-board"] }),
      cache.invalidateQueries({ queryKey: ["disruptions"] }),
      cache.invalidateQueries({
        queryKey: ["records"],
        predicate: (q) =>
          ["equipment", "dashboard", "maintenance", "schedule"].includes(
            String(q.queryKey[2]),
          ),
      }),
    ]);
}
export function useFleetMutation<T>(
  operation: () => Promise<T>,
  message: string,
  done: (result: T) => void,
) {
  const refresh = useRefreshFleet();
  return useMutation({
    mutationFn: operation,
    onSuccess: async (result) => {
      await refresh();
      toast.success(message);
      done(result);
    },
  });
}
