import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/display";
import { Pagination } from "@/components/shared/DataTable";
import {
  LoadingSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/states";
import { PermissionGuard } from "@/components/navigation/guards";
import { useAccount } from "@/features/auth/hooks";
import { useFleet } from "./hooks";
import { FleetSummary, FleetFiltersBar, FleetTable } from "./components";
import { EquipmentDetails } from "./EquipmentDetails";
import { EquipmentForm, TypeForm } from "./EquipmentForm";
import type { FleetFilters, FeaturePage } from "./types";

const initial: FleetFilters = {
  page: 1,
  status: "",
  typeId: "",
  kind: "",
  q: "",
};
function List({ page }: { page: FeaturePage }) {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState<FleetFilters>(() => ({
    ...initial,
    status:
      params.get("status") === "AVAILABLE"
        ? "AVAILABLE"
        : params.get("status") === "IN_USE"
          ? "IN_USE"
          : "",
  }));
  const [dialog, setDialog] = useState<"add" | "type" | null>(null);
  const { list, catalog, summary } = useFleet(filters);
  const account = useAccount();
  const close = () => setDialog(null);
  const go = (page: number) =>
    setFilters((previous) => ({ ...previous, page }));
  const refresh = () => {
    void list.refetch();
    void summary.refetch();
    void catalog.refetch();
  };
  const error = list.error ?? summary.error ?? catalog.error;
  return (
    <div className="stack gap-5">
      <PageHeader page={page}>
        <PermissionGuard resource="equipment">
          <div className="flex gap-2 flex-wrap">
            <Button
              variant="outline"
              disabled={!catalog.data}
              onClick={() => setDialog("type")}
            >
              Add type
            </Button>
            <Button
              disabled={!catalog.data?.data.types.length}
              onClick={() => setDialog("add")}
            >
              <Plus />
              Add Equipment
            </Button>
          </div>
        </PermissionGuard>
      </PageHeader>
      {summary.data && (
        <div>
          <FleetSummary counts={summary.data.data} />
          <p className="text-xs text-secondary mt-2">
            Assigned includes reserved and in-use equipment. Unavailable
            includes equipment under maintenance, broken down or retired.
          </p>
        </div>
      )}
      {catalog.data && (
        <FleetFiltersBar
          filters={filters}
          types={catalog.data.data.types}
          change={(patch) =>
            setFilters((prev) => ({ ...prev, ...patch, page: 1 }))
          }
        />
      )}
      {error ? (
        <ErrorState error={error} retry={refresh} />
      ) : !list.data || !catalog.data || !summary.data ? (
        <LoadingSkeleton />
      ) : list.data.data.length ? (
        <>
          <FleetTable
            assets={list.data.data}
            prices={account.role !== "MECHANIC"}
          />
          <Pagination
            page={filters.page}
            limit={list.data.meta.limit ?? 10}
            total={list.data.meta.total ?? 0}
            onChange={go}
          />
        </>
      ) : (
        <>
          <EmptyState
            title="No equipment found"
            description="Check your filters or register equipment to start the fleet."
          />
          <Button variant="outline" onClick={() => setFilters(initial)}>
            Clear filters
          </Button>
        </>
      )}
      {catalog.data && dialog === "add" && (
        <EquipmentForm
          catalog={catalog.data.data}
          close={close}
          saved={() => {
            close();
            setFilters(initial);
          }}
        />
      )}
      {catalog.data && dialog === "type" && (
        <TypeForm catalog={catalog.data.data} close={close} />
      )}
    </div>
  );
}
export function Page({ page }: { page: FeaturePage }) {
  const { id } = useParams();
  return id ? (
    <EquipmentDetails key={id} id={id} page={page} />
  ) : (
    <List page={page} />
  );
}
