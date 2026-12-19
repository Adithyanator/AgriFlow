import { PieChart, Pie, Cell } from "recharts";
import {
  Wallet,
  CalendarCheck,
  IndianRupee,
  Receipt,
  ArrowUpRight,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import type { Row } from "@agriflow/shared";
import { ChartContainer } from "@/components/charts/ChartContainer";
import { CurrencyDisplay, StatCard } from "@/components/shared/display";
import { DataTable } from "@/components/shared/DataTable";
import {
  LoadingSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/states";
import { defaults, records } from "@/lib/api";
import { human } from "@/lib/utils";
export function Overview({ rows }: { rows: Row[] }) {
  const data = rows[0].values;
  const bookings = useQuery({
    queryKey: ["dashboard-bookings"],
    queryFn: () => records("bookings", { ...defaults, limit: 5 }),
  });
  const fleet = [
    "AVAILABLE",
    "RESERVED",
    "IN_USE",
    "BREAKDOWN",
    "MAINTENANCE",
  ].map((name, i) => ({
    name: human(name),
    value: Number(data[name] || 0),
    color:
      "var(--color-" +
      ["primary", "accent", "info", "danger", "warning"][i] +
      ")",
  }));
  const total = Number(data.Available) + Number(data.Unavailable);
  return (
    <>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {["Revenue", "Collected", "Outstanding", "Active bookings"].map(
          (label, i) => {
            const Icon = [IndianRupee, Wallet, Receipt, CalendarCheck][i];
            return (
              <StatCard
                key={label}
                label={label}
                icon={
                  <Icon className="text-primary hidden sm:block" size={19} />
                }
                value={
                  i < 3 ? (
                    <CurrencyDisplay value={Number(data[label])} />
                  ) : (
                    data[label]
                  )
                }
              />
            );
          },
        )}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_1.8fr] min-w-0">
        <section className="panel p-5 min-w-0">
          <h2>Fleet availability</h2>
          <p className="muted">{total} machines · excludes attachments</p>
          <div className="relative">
            <ChartContainer label="Machines by status">
              <PieChart>
                <Pie
                  data={fleet}
                  dataKey="value"
                  innerRadius={65}
                  outerRadius={82}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {fleet.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
            <div className="absolute inset-0 grid place-content-center text-center">
              <strong className="text-3xl">{data.Available}</strong>
              <span className="muted">Available</span>
            </div>
          </div>
          {fleet.map((item) => (
            <p className="flex items-center gap-2 py-1" key={item.name}>
              <span
                className="rounded-full size-2"
                style={{ background: item.color }}
              />
              {item.name}
              <strong className="ml-auto">{item.value}</strong>
            </p>
          ))}
        </section>
        <section className="min-w-0 stack content-start">
          <div className="flex items-center justify-between">
            <h2>Recent bookings</h2>
            <Link to="/bookings" className="text-primary font-semibold">
              View all →
            </Link>
          </div>
          {bookings.isPending ? (
            <LoadingSkeleton />
          ) : bookings.error ? (
            <ErrorState error={bookings.error} />
          ) : bookings.data.data.length ? (
            <DataTable
              rows={bookings.data.data}
              columns={["Farmer", "Service", "Status"]}
              detail="/bookings/"
            />
          ) : (
            <EmptyState />
          )}
          <Link
            className="p-4 rounded-xl bg-accent/10 text-accent flex items-center justify-between font-semibold"
            to="/maintenance"
          >
            {data["Service alerts"]} open maintenance{" "}
            {data["Service alerts"] === "1" ? "record" : "records"}{" "}
            <ArrowUpRight size={18} />
          </Link>
        </section>
      </div>
      <div className="flex justify-between flex-wrap gap-3 muted">
        <span>All-time invoice and payment allocations · live database</span>
        <select aria-label="Dashboard period" disabled>
          <option>Daily / weekly / seasonal filters planned</option>
        </select>
      </div>
    </>
  );
}
