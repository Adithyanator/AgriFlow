import { useState } from "react";
import { Action, Workspace } from "../maintenance/Workspace";
import { PageHeader } from "@/components/shared/display";
import type { FeaturePage } from "./types";
import { billDate, money } from "../finance/invoice-display";
import "../finance/invoice-print.css";
type Desk = {
  workers: { name: string; id: string }[];
  sheets: {
    id: string;
    name: string;
    date: string;
    jobId: string;
    hours: string;
    approved: boolean;
    verified: boolean;
  }[];
  records: {
    name: string;
    from: string;
    to: string;
    id: string;
    rate: string;
    status: string;
    hours: string;
    total: string;
  }[];
};
export function Page({ page }: { page: FeaturePage }) {
  const [chosen, set] = useState("");
  return (
    <Workspace<Desk> path="payroll/desk">
      {(d) => (
        <>
          <div className="print:hidden">
            <PageHeader page={page} />
          </div>
          {!chosen && (
            <>
              <Action
                title="Approve verified hours for period"
                path="payroll"
                fields={[
                  ["operatorId", "Operator and current wage", d.workers],
                  ["from", "First day", "date"],
                  ["to", "Last day", "date"],
                ]}
              />
              <h2>Operator timesheets</h2>
              {!d.sheets.length && <p>No timesheets.</p>}
              {d.sheets.map((t) => (
                <p key={t.id}>
                  {billDate(t.date)} · {t.name} · {t.hours} h ·{" "}
                  {t.approved
                    ? "Assigned to payroll"
                    : t.verified
                      ? "Verified"
                      : "Review required"}{" "}
                  · Job {t.jobId}
                </p>
              ))}
              <h2>Payroll history</h2>
              {!d.records.length && <p>No payroll records.</p>}
            </>
          )}
          {d.records
            .filter((r) => !chosen || chosen === r.id)
            .map((r) => (
              <article
                className="invoice-paper panel p-5 stack gap-2"
                key={r.id}
              >
                <h2>Dharti Agri Rentals · {r.name}</h2>
                <p>
                  {billDate(r.from)} – {billDate(r.to)}
                </p>
                <p>
                  {r.hours} hours × ₹{r.rate} = {money(r.total)} ·{" "}
                  {r.status === "PAID"
                    ? "Paid"
                    : r.status === "APPROVED"
                      ? "Outstanding"
                      : "Draft"}
                </p>
                {chosen ? (
                  <>
                    <button onClick={() => window.print()}>
                      Print wage statement
                    </button>
                    <button onClick={() => set("")}>Back</button>
                  </>
                ) : (
                  <button onClick={() => set(r.id)}>View statement</button>
                )}
                {r.status === "APPROVED" && (
                  <Action
                    title="Mark wages paid"
                    path="payroll/pay"
                    values={{ payrollId: r.id }}
                  />
                )}
              </article>
            ))}
        </>
      )}
    </Workspace>
  );
}
