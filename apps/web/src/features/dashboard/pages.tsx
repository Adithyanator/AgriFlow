import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
import { FormField } from "@/components/forms";
import { money, billDate } from "../finance/invoice-display";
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
  Overdue: "/finance/khata",
  "Active bookings": "/bookings",
  Maintenance: "/maintenance",
  Breakdowns: "/breakdowns",
  "Service alerts": "/maintenance",
  "Overdue tools": "/tools/overdue",
  "Low stock": "/inventory",
};
function Bars({
  title,
  items,
}: {
  title: string;
  items: Record<string, string>;
}) {
  const max = Math.max(1, ...Object.values(items).map(Number));
  return (
    <section className="panel p-5 stack gap-3">
      <h2>{title}</h2>
      {!Object.keys(items).length && <p>No activity recorded.</p>}
      {Object.entries(items).map(([name, value]) => (
        <div key={name}>
          <div className="flex justify-between gap-2">
            <span>{name}</span>
            <strong>{money(value)}</strong>
          </div>
          <progress
            className="w-full accent-green-700"
            value={Number(value)}
            max={max}
          />
        </div>
      ))}
    </section>
  );
}
export function Page({ page }: { page: FeaturePage }) {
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
      <PageHeader page={page} />
      <div className="panel p-4 flex gap-3 flex-wrap items-end">
        {[1, 7, 30].map((n) => (
          <Button key={n} variant="outline" onClick={() => set(dates(n))}>
            {n === 1 ? "Today" : n + " days"}
          </Button>
        ))}
        {(["from", "to"] as const).map((k) => (
          <FormField key={k} label={k === "from" ? "From" : "Through"}>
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
          {["Selected period", "Current balances and operations"].map(
            (title, i) => (
              <section key={title} className="stack gap-3">
                <h2>{title}</h2>
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                  {Object.entries(data.metrics)
                    .slice(i ? 4 : 0, i ? undefined : 4)
                    .map(([k, v]) => (
                      <Link
                        className="panel p-4 hover:underline"
                        to={links[k] ?? "/fleet"}
                        key={k}
                      >
                        <span className="muted">{k}</span>
                        <div className="text-xl text-primary font-bold">
                          {typeof v === "number" ? v : money(v)}
                        </div>
                      </Link>
                    ))}
                </div>
              </section>
            ),
          )}
          <div className="grid lg:grid-cols-2 gap-4">
            <Bars
              title="Monthly rental income"
              items={Object.fromEntries(
                data.trend.map((t) => [t.month, t.earned]),
              )}
            />
            <Bars
              title="Monthly expenses"
              items={Object.fromEntries(
                data.trend.map((t) => [t.month, t.cost]),
              )}
            />
            <Bars title="Current village balances" items={data.villages} />
            <Bars title="Receipts by method" items={data.methods} />
          </div>
          <section className="panel p-5 stack gap-3">
            <h2>Machine contribution</h2>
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
                className="grid sm:grid-cols-2 lg:grid-cols-5 border-b py-3 gap-2"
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
              <Link key={p.id} to="/finance/payments">
                {billDate(p.paidAt)} · {p.farmer.name} · {money(p.amount)}
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
