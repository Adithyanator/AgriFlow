import { Link, useNavigate } from "react-router-dom";
import {
  Boxes,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Tractor,
  Settings2,
  Wrench,
} from "lucide-react";
import { EquipmentStatus } from "@agriflow/shared";
import {
  StatCard,
  StatusBadge,
  CurrencyDisplay,
} from "@/components/shared/display";
import { FilterBar, SearchInput } from "@/components/forms";
import { human, cn } from "@/lib/utils";
import type { Catalog, Equipment, FleetFilters, Rate, Summary } from "./types";

export function FleetSummary({ counts }: { counts: Summary }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      <StatCard
        label="Total equipment"
        value={counts.total}
        icon={<Boxes size={19} className="text-accent" />}
      />
      <StatCard
        label="Available"
        value={counts.available}
        icon={<CheckCircle2 size={19} className="text-primary" />}
      />
      <StatCard
        label="Assigned"
        value={counts.assigned}
        icon={<CalendarCheck size={19} className="text-info" />}
      />
      <StatCard
        label="Unavailable"
        value={counts.unavailable}
        icon={<Wrench size={19} className="text-warning" />}
      />
    </div>
  );
}

export function FleetFiltersBar({
  filters,
  types,
  change,
}: {
  filters: FleetFilters;
  types: Catalog["types"];
  change: (change: Partial<FleetFilters>) => void;
}) {
  return (
    <FilterBar>
      <div className="grow min-w-0 max-sm:basis-full">
        <SearchInput
          placeholder="Search code, name or registration"
          value={filters.q}
          onChange={(q) => change({ q })}
        />
      </div>
      <select
        className="max-sm:grow max-sm:basis-1/3"
        aria-label="Equipment type"
        value={filters.typeId}
        onChange={(e) => change({ typeId: e.target.value })}
      >
        <option value="">All types</option>
        {types.map((t) => (
          <option value={t.id} key={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <select
        className="max-sm:grow max-sm:basis-1/3"
        aria-label="Operational status"
        value={filters.status}
        onChange={(e) => change({ status: e.target.value })}
      >
        <option value="">All statuses</option>
        {Object.values(EquipmentStatus).map((s) => (
          <option key={s} value={s}>
            {human(s)}
          </option>
        ))}
      </select>
      <select
        className="max-sm:grow max-sm:basis-1/3"
        aria-label="Equipment category"
        value={filters.kind}
        onChange={(e) => change({ kind: e.target.value })}
      >
        <option value="">All equipment</option>
        <option value="false">Machines</option>
        <option value="true">Attachments</option>
      </select>
    </FilterBar>
  );
}

export function Price({ rate }: { rate?: Rate | null }) {
  return rate ? (
    <span className="tabular-nums [overflow-wrap:anywhere]">
      <CurrencyDisplay value={Number(rate.amount)} />
      <span className="text-secondary text-xs">
        {" "}
        / {rate.unit === "HOUR" ? "hr" : "acre"}
      </span>
    </span>
  ) : (
    <>—</>
  );
}
export function ServiceIndicator({ asset }: { asset: Equipment }) {
  const { state, remainingHours, overdueHours } = asset.maintenance;
  if (state === "NOT_APPLICABLE") return null;
  return (
    <span
      className={cn(
        "text-xs font-medium",
        state === "OVERDUE"
          ? "text-danger"
          : state === "DUE" || state === "DUE_SOON"
            ? "text-amber-800"
            : "text-secondary",
      )}
    >
      {state === "OVERDUE"
        ? overdueHours + " h overdue"
        : state === "DUE"
          ? "Service due"
          : state === "DUE_SOON"
            ? "Due soon · " + remainingHours + " h left"
            : state === "HEALTHY"
              ? remainingHours + " h to service"
              : "Service not set"}
    </span>
  );
}
export function FleetTable({
  assets,
  prices,
}: {
  assets: Equipment[];
  prices: boolean;
}) {
  const navigate = useNavigate();
  return (
    <div className="panel overflow-x-auto [overflow-wrap:anywhere]">
      <table aria-label="Equipment" className="w-full max-lg:block">
        <thead className="max-lg:sr-only">
          <tr>
            {[
              "Equipment",
              "Type",
              ...(prices ? ["Rental rate"] : []),
              "Engine hours",
              "Status",
              "",
            ].map((c) => (
              <th scope="col" key={c}>
                {c || <span className="sr-only">Details</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-lg:block">
          {assets.map((asset) => {
            const Icon = asset.isAttachment ? Settings2 : Tractor;
            return (
              <tr
                key={asset.id}
                onClick={(e) => {
                  if (
                    e.target instanceof HTMLElement &&
                    e.target.closest("a, button")
                  )
                    return;
                  navigate("/fleet/" + asset.id);
                }}
                title="Click to open equipment details"
                className="cursor-pointer max-lg:grid max-lg:grid-cols-2 max-lg:gap-y-3 max-lg:p-4 max-lg:border-b last:border-b-0 hover:bg-tint/75 active:bg-tint transition-colors max-lg:[&_td]:border-0 max-lg:[&_td]:p-0"
              >
                <td className="max-lg:col-span-2 min-w-0">
                  <Link
                    to={"/fleet/" + asset.id}
                    className="flex items-center gap-3 group"
                  >
                    <span
                      className={cn(
                        "p-2 rounded-lg",
                        asset.isAttachment
                          ? "bg-accent/10 text-accent"
                          : "bg-tint text-primary",
                      )}
                    >
                      <Icon size={19} />
                    </span>
                    <span className="min-w-0 break-words">
                      <strong className="group-hover:underline">
                        {asset.name}
                      </strong>
                      <span className="block text-xs text-secondary mt-0.5">
                        {asset.code}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="break-words min-w-0">
                  {asset.typeName}
                  <span className="block text-xs text-secondary">
                    {asset.isAttachment ? "Attachment" : "Machine"}
                  </span>
                </td>
                {prices && (
                  <td className="max-lg:text-right">
                    <Price rate={asset.rate} />
                  </td>
                )}
                <td className="tabular-nums">
                  <div>
                    {asset.engineHours === null
                      ? "—"
                      : asset.engineHours + " h"}
                  </div>
                  <ServiceIndicator asset={asset} />
                </td>
                <td className="max-lg:text-right">
                  <StatusBadge status={asset.status} />
                </td>
                <td className="max-lg:hidden">
                  <Link
                    to={"/fleet/" + asset.id}
                    aria-label={"View " + asset.code}
                    className="text-secondary hover:text-primary"
                  >
                    <ChevronRight size={18} />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
