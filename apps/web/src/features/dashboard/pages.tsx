import {
  ArrowUpRight,
  ChevronRight,
  Banknote,
  Wallet,
  ReceiptText,
  ClipboardCheck,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
import { FormField } from "@/components/forms";
import { money, billDate } from "../finance/invoice-display";
import { useLanguage } from "@/lib/i18n";
import type { FeaturePage } from "./types";
type Overview = {
  capacity: number;
  trend: { month: string; earned: string; cost: string }[];
  metrics: Record<string, string | number>;
  rows: {
    id: string;
    name: string;
    hours: string;
    contribution: string;
    revenue: string;
    cost: string;
    utilization: string;
  }[];
  villages: Record<string, string>;
  methods: Record<string, string>;
  payments: {
    id: string;
    amount: string;
    paidAt: string;
    farmer: { name: string };
  }[];
  seasons: { name: string; id: string; startsAt: string; endsAt: string }[];
};
const day = (date: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(date);
const dates = (days: number) => ({
  from: day(new Date(Date.now() - (days - 1) * 86400000)),
  to: day(new Date()),
});
const links: Record<string, string> = {
  "Rental revenue": "/finance/invoices",
  Collected: "/finance/payments",
  "Operating costs": "/reports/machines",
  "Completed jobs": "/jobs",
  Outstanding: "/finance/khata",
  Overdue: "/finance/invoices?overdue=true",
  Available: "/fleet?status=AVAILABLE",
  "In operation": "/fleet?status=IN_USE",
  "Active bookings": "/bookings",
  Maintenance: "/maintenance",
  Breakdowns: "/breakdowns",
  "Service alerts": "/maintenance",
  "Overdue tools": "/tools/overdue",
  "Low stock": "/inventory?stock=low",
};
function Bar({
  value,
  max,
  expense = false,
}: {
  value: string;
  max: number;
  expense?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="h-2.5 rounded-full overflow-hidden bg-muted"
    >
      <div
        className={
          "h-full rounded-full " + (expense ? "bg-accent" : "bg-primary")
        }
        style={{ width: Math.max(0, (Number(value) / max) * 100) + "%" }}
      />
    </div>
  );
}
function Distribution({
  title,
  items,
  to,
}: {
  title: string;
  items: Record<string, string>;
  to: string;
}) {
  const { t } = useLanguage();
  const entries = Object.entries(items).sort(
    (a, b) => Number(b[1]) - Number(a[1]),
  );
  const max = Math.max(0.01, Number(entries[0]?.[1] ?? 0));
  return (
    <section className="panel p-4 md:p-5 min-w-0">
      <Link
        to={to}
        className="flex items-center justify-between gap-2 mb-4 hover:underline"
      >
        <h2>{t(title)}</h2>
        <ArrowUpRight size={16} />
      </Link>
      <div className="grid gap-4 max-h-64 overflow-y-auto pr-1">
        {!entries.length && <p className="muted">No activity recorded.</p>}
        {entries.map(([name, value]) => (
          <div key={name}>
            <div className="flex justify-between gap-2 mb-1.5">
              <span>{name}</span>
              <strong>{money(value)}</strong>
            </div>
            <Bar value={value} max={max} />
          </div>
        ))}
      </div>
    </section>
  );
}
function Summary({
  data,
  filter,
}: {
  data: Overview;
  filter: { from: string; to: string };
}) {
  const { t, hint } = useLanguage();
  const query = "?" + new URLSearchParams(filter);
  const max = data.trend.reduce(
    (n, t) => Math.max(n, Number(t.earned), Number(t.cost)),
    0.01,
  );
  const cards = [
    "Rental revenue",
    "Collected",
    "Operating costs",
    "Completed jobs",
  ];
  const alerts = [
    "Overdue",
    "Breakdowns",
    "Service alerts",
    "Overdue tools",
    "Low stock",
  ];
  const metrics = data.metrics;
  return (
    <>
      <section className="grid gap-3">
        <h2>{t("Selected period")}</h2>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
          {cards.map((key, i) => {
            const Icon = [Banknote, Wallet, ReceiptText, ClipboardCheck][i];
            const v = metrics[key];
            const accent = [
              "border-t-primary",
              "border-t-deep",
              "border-t-accent",
              "border-t-gold",
            ][i];
            return (
              <Link
                key={key}
                title={hint(key)}
                to={links[key] + (i === 0 || i === 2 ? query : "")}
                className={
                  "panel border-t-4 " +
                  accent +
                  " p-4 md:p-5 grid gap-3 hover:shadow-md hover:border-primary/40 transition-shadow min-w-0"
                }
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-tint text-primary p-2.5">
                    <Icon size={18} />
                  </span>
                  <ArrowUpRight size={16} className="text-secondary" />
                </div>
                <span className="font-medium text-secondary">{t(key)}</span>
                <strong className="text-xl md:text-2xl tabular-nums tracking-tight text-foreground">
                  {typeof v === "string" ? money(v) : v}
                </strong>
              </Link>
            );
          })}
        </div>
      </section>
      <div className="grid xl:grid-cols-3 gap-4 items-start">
        <section className="panel p-4 md:p-5 xl:col-span-2 min-w-0">
          <h2>{t("Monthly performance")}</h2>
          <div className="flex gap-5 text-xs text-secondary my-4">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="inline-block size-2.5 bg-primary rounded-full" />
              {t("Rental revenue")}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="inline-block size-2.5 bg-accent rounded-full" />
              {t("Operating costs")}
            </span>
          </div>
          <div className="grid gap-4 max-h-72 overflow-auto pr-1">
            {!data.trend.length && (
              <p className="muted">
                No activity for these dates. Try a different period or season.
              </p>
            )}
            {data.trend.map((t) => (
              <div
                key={t.month}
                className="grid items-center gap-x-3 gap-y-2 grid-cols-[auto_minmax(0,1fr)_auto] text-xs md:text-sm tabular-nums"
              >
                <strong className="row-span-2">
                  {new Date(t.month + "-01T00:00:00Z").toLocaleDateString(
                    "en-IN",
                    {
                      month: "short",
                      year: "2-digit",
                      timeZone: "Asia/Kolkata",
                    },
                  )}
                </strong>
                <Bar value={t.earned} max={max} />
                <span className="text-right">{money(t.earned)}</span>
                <Bar value={t.cost} max={max} expense />
                <span className="text-right">{money(t.cost)}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="panel p-4 md:p-5">
          <h2 className="mb-3">{t("Attention needed now")}</h2>
          {alerts.map((key) => {
            const v = metrics[key];
            return (
              <Link
                key={key}
                title={hint(key)}
                to={links[key]}
                className="flex items-center gap-2 border-t py-3 hover:text-primary"
              >
                <span className="flex-1">{t(key)}</span>
                <strong
                  className={
                    "rounded-md px-2 py-1 tabular-nums " +
                    (Number(v) > 0
                      ? "bg-amber-50 text-amber-900"
                      : "bg-tint text-primary")
                  }
                >
                  {typeof v === "string" ? money(v) : v}
                </strong>
                <ChevronRight size={15} />
              </Link>
            );
          })}
        </section>
      </div>
      <section className="grid gap-3">
        <h2>{t("Current balances and operations")}</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {[
            "Outstanding",
            "Active bookings",
            "Equipment",
            "Available",
            "In operation",
            "Maintenance",
          ].map((key) => {
            const v = metrics[key];
            return (
              <Link
                key={key}
                title={hint(key)}
                to={links[key] ?? "/fleet"}
                className="panel p-4 hover:shadow-md"
              >
                <span className="text-secondary text-sm">{t(key)}</span>
                <div className="font-bold text-primary text-lg tabular-nums mt-2">
                  {typeof v === "string" ? money(v) : v}
                </div>
              </Link>
            );
          })}
        </div>
      </section>
      <div className="grid md:grid-cols-2 gap-4">
        <Distribution
          title="Current village balances"
          items={data.villages}
          to="/finance/khata"
        />
        <Distribution
          title="Receipts by method"
          items={data.methods}
          to="/finance/payments"
        />
      </div>
    </>
  );
}
export function Page({ page }: { page: FeaturePage }) {
  const { t } = useLanguage();
  const [filter, set] = useState(() => dates(30));
  const valid = !!filter.from && !!filter.to && filter.from <= filter.to;
  const query = useQuery({
    queryKey: ["overview", filter],
    enabled: valid,
    queryFn: () =>
      api<Overview>("dashboard/overview?" + new URLSearchParams(filter)),
  });
  const data = query.data?.data;
  return (
    <div className="stack gap-5 [overflow-wrap:anywhere]">
      <PageHeader page={page}>
        <Link
          className="font-semibold text-primary inline-flex items-center gap-1"
          to="/reports"
        >
          {t("Business reports")} <ArrowUpRight size={16} />
        </Link>
      </PageHeader>
      <div className="panel p-3 md:p-4 flex gap-2 flex-wrap items-end [&_input]:max-w-full [&>*]:min-w-0">
        {[1, 7, 30].map((n) => (
          <Button
            key={n}
            aria-pressed={
              filter.from === dates(n).from && filter.to === dates(n).to
            }
            variant={
              filter.from === dates(n).from && filter.to === dates(n).to
                ? "default"
                : "outline"
            }
            onClick={() => set(dates(n))}
          >
            {n === 1 ? t("Today") : t(n + " days")}
          </Button>
        ))}
        {(["from", "to"] as const).map((k) => (
          <FormField key={k} label={t(k === "from" ? "From" : "Through")}>
            <input
              type="date"
              value={filter[k]}
              onChange={(e) => set({ ...filter, [k]: e.target.value })}
            />
          </FormField>
        ))}
        {data?.seasons.map((s) => (
          <Button
            key={s.id}
            variant="outline"
            onClick={() =>
              set({
                from: day(new Date(s.startsAt)),
                to: day(new Date(s.endsAt)),
              })
            }
          >
            {s.name}
          </Button>
        ))}
      </div>
      {!valid ? (
        <p role="alert">Choose dates in chronological order.</p>
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : !data ? (
        <LoadingSkeleton />
      ) : (
        <>
          <Summary data={data} filter={filter} />
          <section className="panel p-4 md:p-5 stack gap-3">
            <Link
              to={"/reports/machines?" + new URLSearchParams(filter)}
              className="flex items-center justify-between"
            >
              <h2>Machine contribution</h2>
              <ArrowUpRight size={16} />
            </Link>
            <p>
              Revenue excludes tax. Costs include fuel, approved wages and
              recorded expenses. Utilization uses billable hours divided by{" "}
              {data.capacity} calendar hours per active machine.
            </p>
            {!data.rows.length && <p>No powered machines registered.</p>}
            {data.rows.map((r) => (
              <Link
                key={r.id}
                to={"/fleet/" + r.id}
                className="grid grid-cols-2 lg:grid-cols-5 border-t py-3 gap-2 hover:bg-tint tabular-nums"
              >
                <strong>{r.name}</strong>
                <span>
                  {r.hours} h · {r.utilization}%
                </span>
                <span>Earned {money(r.revenue)}</span>
                <span>Cost {money(r.cost)}</span>
                <strong>Net {money(r.contribution)}</strong>
              </Link>
            ))}
          </section>
          <section className="panel p-5 stack gap-3">
            <h2>Recent receipts</h2>
            {!data.payments.length && <p>No receipts during this period.</p>}
            {data.payments.map((p) => (
              <Link
                key={p.id}
                className="border-t pt-3 flex justify-between gap-3 hover:text-primary"
                to="/finance/payments"
              >
                <span>
                  {billDate(p.paidAt)} · {p.farmer.name}
                </span>
                <strong>{money(p.amount)}</strong>
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
