import type { FeatureOptions, PageSpec } from "@/config/pages";
import type { Row } from "@agriflow/shared";
import { CheckCircle2, Circle } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const steps = [
  "REQUESTED",
  "QUEUED",
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
] as const;

const stepLabels: Record<string, string> = {
  REQUESTED: "Requested",
  QUEUED: "Queued",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Field",
  COMPLETED: "Completed",
};

function BookingTracker({ page, rows }: { page: PageSpec; rows: Row[] }) {
  const { t } = useLanguage();
  if (page.path !== "/farmer/bookings" || !rows.length) return null;
  const active =
    rows.find((r) => !["COMPLETED", "CANCELLED"].includes(r.status)) ?? rows[0];
  const idx = steps.indexOf(
    active.status === "SCHEDULED"
      ? "ASSIGNED"
      : (active.status as (typeof steps)[number]),
  );
  return (
    <section className="passbook-sheet p-4 sm:p-5 stack gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow text-accent">{t("Booking progress")}</p>
          <h2 className="text-base mt-0.5">
            {active.title} · {active.values.Service}
          </h2>
        </div>
        <span className="text-xs font-semibold text-primary">
          {active.status}
        </span>
      </div>
      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {steps.map((s, i) => {
          const done = idx >= i;
          return (
            <li
              key={s}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold",
                done
                  ? "bg-tint border-primary/30 text-primary"
                  : "bg-white border-border text-secondary",
              )}
            >
              {done ? (
                <CheckCircle2 size={15} className="shrink-0" />
              ) : (
                <Circle size={15} className="shrink-0 opacity-50" />
              )}
              <span>{stepLabels[s]}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export const options: FeatureOptions = {
  label: "Farmer Dashboard",
  Panel: BookingTracker,
};
