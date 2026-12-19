import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/display";
import { FormField } from "@/components/forms";
import { Workspace } from "../maintenance/Workspace";
import type { FeaturePage } from "./types";
import { csv } from "./csv";
import "../finance/invoice-print.css";
type Result = {
  seasons: { id: string; name: string; startsAt: string; endsAt: string }[];
  rows: {
    id: string;
    name: string;
    values: Record<string, string | number>;
    links: string[];
  }[];
};
const day = (t: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(t);
const dates = (days: number) => ({
  from: day(Date.now() - (days - 1) * 86400000),
  to: day(Date.now()),
});
export function Page({ page }: { page: FeaturePage }) {
  const [period, set] = useState(() => {
      const params = new URLSearchParams(window.location.search);
      const from = params.get("from"),
        to = params.get("to");
      return from && to ? { from, to } : dates(30);
    }),
    [q, search] = useState(""),
    [index, go] = useState(0),
    [sort, by] = useState("Name"),
    [desc, reverse] = useState(false);
  const mode =
    page.path.split("/").pop() === "reports"
      ? "machines"
      : page.path.split("/").pop()!;
  const change = (p: typeof period) => {
    set(p);
    go(0);
  };
  return (
    <div className="invoice-paper stack gap-4">
      <PageHeader page={page} />
      <nav className="flex gap-4 text-primary">
        {["machines", "villages", "utilization"].map((m) => (
          <Link key={m} to={"/reports/" + m}>
            {m}
          </Link>
        ))}
      </nav>
      <div className="print:hidden flex items-end flex-wrap gap-3">
        {[1, 7, 30].map((n) => (
          <Button key={n} variant="outline" onClick={() => change(dates(n))}>
            {n === 1 ? "Today" : n + " days"}
          </Button>
        ))}
        {(["from", "to"] as const).map((k) => (
          <FormField key={k} label={k}>
            <input
              type="date"
              value={period[k]}
              onChange={(e) => change({ ...period, [k]: e.target.value })}
            />
          </FormField>
        ))}
        <FormField label={mode === "villages" ? "Village" : "Machine"}>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
        </FormField>
      </div>
      <p>
        {period.from} – {period.to} · IST
      </p>
      {mode === "utilization" && (
        <p>
          Billable hours ÷ calendar hours. Downtime estimates use service record
          and fault lifetimes and may overlap. Idle excludes both estimates.
        </p>
      )}
      {mode === "villages" && (
        <p>
          Payments and current balances apply to invoices issued in this period.
          Farmers are counted by home village.
        </p>
      )}
      <Workspace<Result>
        path={"reports/" + mode + "?" + new URLSearchParams(period)}
      >
        {(d) => {
          const rows = d.rows
            .filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
            .sort(
              (a, b) =>
                String(a.values[sort] ?? a.name).localeCompare(
                  String(b.values[sort] ?? b.name),
                  "en",
                  { numeric: true },
                ) * (desc ? -1 : 1),
            );
          const keys = Object.keys(d.rows[0]?.values ?? {}),
            n = Math.min(index, Math.max(0, Math.ceil(rows.length / 10) - 1));
          return (
            <>
              <div className="flex gap-3 flex-wrap print:hidden">
                {d.seasons.map((s) => (
                  <Button
                    key={s.id}
                    variant="outline"
                    onClick={() =>
                      change({
                        from: day(Date.parse(s.startsAt)),
                        to: day(Date.parse(s.endsAt)),
                      })
                    }
                  >
                    {s.name}
                  </Button>
                ))}
                <select
                  aria-label="Sort"
                  value={sort}
                  onChange={(e) => by(e.target.value)}
                >
                  {["Name", ...keys].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <Button variant="outline" onClick={() => reverse(!desc)}>
                  {desc ? "Descending" : "Ascending"}
                </Button>
                <Button
                  disabled={!rows.length}
                  onClick={() => {
                    const url = URL.createObjectURL(
                      new Blob(
                        [
                          csv([
                            ["Name", ...keys],
                            ...rows.map((r) => [
                              r.name,
                              ...Object.values(r.values),
                            ]),
                          ]),
                        ],
                        { type: "text/csv;charset=utf-8" },
                      ),
                    );
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = mode + ".csv";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  Export CSV
                </Button>
                <Button onClick={() => window.print()}>Print</Button>
              </div>
              {!rows.length && <p>No matching records.</p>}
              {rows.map((r, i) => (
                <article
                  key={r.id}
                  className={
                    "panel p-4 break-inside-avoid " +
                    (Math.floor(i / 10) === n ? "" : "hidden print:block")
                  }
                >
                  <h2>{r.name}</h2>
                  <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 my-3">
                    {Object.entries(r.values).map(([k, v]) => (
                      <div key={k}>
                        <dt className="muted">{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {mode !== "villages" && (
                    <Link className="text-primary" to={"/fleet/" + r.id}>
                      Machine details
                    </Link>
                  )}
                  {r.links.map((link) => (
                    <Link className="text-primary block" key={link} to={link}>
                      {link}
                    </Link>
                  ))}
                </article>
              ))}
              <div className="flex gap-3 print:hidden">
                <Button disabled={!n} onClick={() => go(n - 1)}>
                  Previous
                </Button>
                <span>Page {n + 1}</span>
                <Button
                  disabled={(n + 1) * 10 >= rows.length}
                  onClick={() => go(n + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          );
        }}
      </Workspace>
    </div>
  );
}
