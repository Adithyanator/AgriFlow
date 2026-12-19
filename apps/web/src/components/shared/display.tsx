import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { human, cn, display } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import type { PageSpec } from "@/config/pages";
export function Breadcrumbs({ page }: { page: PageSpec }) {
  const segment = useLocation().pathname.split("/")[1];
  const { t } = useLanguage();
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex items-center gap-1.5 text-xs text-secondary mb-4 flex-wrap"
    >
      <Link to="/">{t("Workspace")}</Link>
      <ChevronRight size={13} />
      {page.path.lastIndexOf("/") > 0 && (
        <>
          {human(segment)}
          <ChevronRight size={13} />
        </>
      )}
      <span aria-current="page">{t(page.title)}</span>
    </nav>
  );
}
export function PageHeader({
  page,
  children,
}: {
  page: PageSpec;
  children?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <header>
      <Breadcrumbs page={page} />
      <div className="flex justify-between gap-4 flex-wrap items-center">
        <div className="max-w-2xl">
          <h1 title={page.description}>{t(page.title)}</h1>
          <p className="muted mt-1.5">{page.description}</p>
        </div>
        {children}
      </div>
    </header>
  );
}
export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap",
        /^(COMPLETED|PAID|AVAILABLE|READY|IN_STOCK|POSTED|RETURNED|RESOLVED|APPROVED)$/.test(
          status,
        )
          ? "bg-tint text-primary border-primary/20"
          : /OVERDUE|BREAKDOWN|LOW|CANCELLED|REJECTED|DAMAGED/.test(status)
            ? "bg-red-50 text-red-900 border-red-200"
            : /PENDING|REQUESTED|PARTIAL|QUEUED|REPAIR|MAINTENANCE|RESCHEDULE/.test(
                  status,
                )
              ? "bg-[#fbf3de] text-[#5c3d0b] border-gold/60"
              : "bg-sky-50 text-sky-900 border-sky-200",
      )}
    >
      <span className="size-1.5 bg-current rounded-full shrink-0" />
      {human(status)}
    </span>
  );
}
export function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <section className="panel p-4 md:p-5 border-t-2 border-t-primary/70">
      <div className="flex gap-2 items-center justify-between text-secondary font-medium text-sm">
        <span>{label}</span>
        {icon && (
          <span className="rounded-lg bg-tint text-primary p-2 shrink-0">
            {icon}
          </span>
        )}
      </div>
      <p className="font-bold mt-3 text-2xl tracking-tight tabular-nums text-foreground">
        {value}
      </p>
    </section>
  );
}
export function CurrencyDisplay({ value }: { value: number }) {
  return (
    <>
      {new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 0,
      }).format(value)}
    </>
  );
}
export function AreaDisplay({
  value,
  unit = "ac",
}: {
  value: number;
  unit?: string;
}) {
  return (
    <>
      {value.toLocaleString("en-IN")} {unit}
    </>
  );
}
export function ActivityTimeline({
  events,
}: {
  events: { title: string; time: string }[];
}) {
  return (
    <ol className="border-l pl-4 stack">
      {events.map((e) => (
        <li key={e.time + e.title}>
          {e.title}
          <time className="block muted">{display(e.time)}</time>
        </li>
      ))}
    </ol>
  );
}
