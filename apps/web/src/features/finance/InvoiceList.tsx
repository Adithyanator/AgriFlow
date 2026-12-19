import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Banknote,
  CalendarClock,
  ChevronRight,
  FileText,
  Wallet,
} from "lucide-react";
import { InvoiceStatus } from "@agriflow/shared";
import { useAccount } from "@/features/auth/hooks";
import { PageHeader, StatCard } from "@/components/shared/display";
import { FilterBar, SearchInput, DateRangePicker } from "@/components/forms";
import { Pagination } from "@/components/shared/DataTable";
import {
  ErrorState,
  LoadingSkeleton,
  EmptyState,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { human } from "@/lib/utils";
import { fetchBills, fetchSummary } from "./api";
import type { Bill, FeaturePage, BillFilters, Summary } from "./types";
import { BillStatus, billDate, money } from "./invoice-display";

const initial: BillFilters = {
  page: 1,
  q: "",
  status: "",
  from: "",
  to: "",
  overdue: false,
};

function Totals({ data }: { data: Summary }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 [overflow-wrap:anywhere] [&_p]:max-sm:text-lg">
      <StatCard
        label="Total invoiced"
        value={money(data.invoiced)}
        icon={<FileText className="text-accent" size={19} />}
      />
      <StatCard
        label="Collected"
        value={money(data.collected)}
        icon={<Banknote className="text-primary" size={19} />}
      />
      <StatCard
        label="Outstanding"
        value={money(data.outstanding)}
        icon={<Wallet className="text-info" size={19} />}
      />
      <StatCard
        label="Overdue invoices"
        value={data.overdue}
        icon={<CalendarClock className="text-warning" size={19} />}
      />
    </div>
  );
}
function Bills({ bills }: { bills: Bill[] }) {
  const navigate = useNavigate();
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full max-lg:block" aria-label="Invoices">
        <thead className="max-lg:sr-only">
          <tr>
            {[
              "Invoice",
              "Farmer",
              "Due date",
              "Status",
              "Total",
              "Outstanding",
            ].map((t) => (
              <th
                scope="col"
                key={t}
                className={
                  ["Total", "Outstanding"].includes(t) ? "text-right" : ""
                }
              >
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-lg:block">
          {bills.map((b) => (
            <tr
              key={b.id}
              onClick={(e) => {
                if (
                  e.target instanceof HTMLElement &&
                  e.target.closest("a, button")
                )
                  return;
                navigate("/finance/invoices/" + b.id);
              }}
              title="Click to open invoice details"
              className="cursor-pointer hover:bg-tint/75 active:bg-tint transition-colors max-lg:grid max-lg:grid-cols-2 max-lg:p-4 max-lg:gap-3 max-lg:border-b last:border-0 max-lg:[&_td]:border-0 max-lg:[&_td]:p-0 [overflow-wrap:anywhere]"
            >
              <td className="max-lg:col-span-2">
                <Link
                  className="text-primary font-semibold hover:underline inline-flex gap-1 items-center"
                  to={"/finance/invoices/" + b.id}
                >
                  {b.number}
                  <ChevronRight size={15} />
                </Link>
                <span className="block text-xs text-secondary mt-1">
                  {b.issuedAt ? "Issued " + billDate(b.issuedAt) : "Unissued"}
                </span>
              </td>
              <td className="font-medium">{b.farmerName}</td>
              <td className="max-lg:text-right">
                <span className="lg:hidden">Due </span>
                {billDate(b.dueAt)}
              </td>
              <td className="max-lg:col-span-2">
                <BillStatus bill={b} />
              </td>
              <td className="tabular-nums lg:text-right">
                <span className="block text-xs text-secondary lg:hidden">
                  Total
                </span>
                {money(b.total)}
              </td>
              <td className="text-right font-semibold tabular-nums">
                <span className="block text-xs text-secondary lg:hidden">
                  Outstanding
                </span>
                {money(b.outstanding)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function InvoiceList({ page }: { page: FeaturePage }) {
  const [params] = useSearchParams();
  const [filters, set] = useState(() => ({
    ...initial,
    overdue: params.get("overdue") === "true",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
  }));
  const update = (next: Partial<BillFilters>) =>
    set((old) => ({ ...old, ...next, page: 1 }));
  const { page: current, ...criteria } = filters;
  const valid = !criteria.from || !criteria.to || criteria.from <= criteria.to;
  const account = useAccount();
  const key = ["invoices", account.id, account.role];
  const bills = useQuery({
    queryKey: [...key, "list", filters],
    queryFn: () => fetchBills(filters),
    enabled: valid,
  });
  const summary = useQuery({
    queryKey: [...key, "summary", criteria],
    queryFn: () => fetchSummary(criteria),
    enabled: valid,
  });
  const problem = bills.error ?? summary.error;
  const reset = (
    <Button variant="outline" onClick={() => set(initial)}>
      Clear filters
    </Button>
  );
  const overview = page.path === "/finance";
  return (
    <div className="stack gap-5">
      <PageHeader page={page}>
        {overview ? (
          <Button asChild>
            <Link to="/finance/invoices">
              View invoices <ChevronRight />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link to="/finance">Finance overview</Link>
          </Button>
        )}
      </PageHeader>
      {summary.data && valid && (
        <div className="stack gap-2">
          <Totals data={summary.data.data} />
          <p className="text-secondary text-xs">
            Totals follow the filters and exclude drafts and voids. Collections
            include posted allocations only.
          </p>
        </div>
      )}
      <section className="panel p-4 stack gap-3">
        <FilterBar>
          <div className="grow min-w-0 max-sm:basis-full">
            <SearchInput
              placeholder="Search invoice or farmer"
              value={filters.q}
              onChange={(q) => update({ q })}
            />
          </div>
          <select
            aria-label="Invoice status"
            className="max-sm:grow"
            value={filters.status}
            onChange={(e) => update({ status: e.target.value })}
          >
            <option value="">All statuses</option>
            {Object.values(InvoiceStatus).map((s) => (
              <option key={s} value={s}>
                {human(s)}
              </option>
            ))}
          </select>
          <label className="inline-flex gap-2 items-center px-2 min-h-10">
            <input
              type="checkbox"
              checked={filters.overdue}
              onChange={(e) => update({ overdue: e.target.checked })}
            />
            Overdue only
          </label>
        </FilterBar>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-secondary text-sm">Issue date</span>
          <div className="min-w-0 max-sm:[&>div]:flex-wrap">
            <DateRangePicker
              from={filters.from}
              to={filters.to}
              onChange={(from, to) => update({ from, to })}
            />
          </div>
          {reset}
        </div>
      </section>
      {!valid ? (
        <p role="alert" className="text-danger">
          Choose an end date on or after the start date.
        </p>
      ) : problem ? (
        <ErrorState
          error={problem}
          retry={() => {
            void bills.refetch();
            void summary.refetch();
          }}
        />
      ) : !bills.data || !summary.data ? (
        <LoadingSkeleton />
      ) : bills.data.data.length ? (
        <>
          <Bills bills={bills.data.data} />
          <Pagination
            page={current}
            limit={bills.data.meta.limit ?? 10}
            total={bills.data.meta.total ?? 0}
            onChange={(p) => set({ ...filters, page: p })}
          />
        </>
      ) : (
        <EmptyState
          title="No invoices found"
          description="Check your filters. New invoices appear when verified jobs are billed."
        />
      )}
    </div>
  );
}
