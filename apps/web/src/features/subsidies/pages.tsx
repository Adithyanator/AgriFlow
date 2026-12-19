import { Action, Workspace } from "../maintenance/Workspace";
import { PageHeader } from "@/components/shared/display";
import type { FeaturePage } from "./types";
import { billDate, money } from "../finance/invoice-display";
type Item = { id: string; name: string };
type Desk = {
  equipment: Item[];
  claims: {
    id: string;
    equipment: Item;
    status: string;
    percentage: string;
    amount: string;
    documentKeys: string[];
  }[];
  history: {
    entityId: string;
    createdAt: string;
    action: string;
    payload: {
      reference?: string;
      purchase?: string;
      appliedAt?: string;
      amount?: string;
      notes?: string;
    } | null;
  }[];
  loans: {
    id: string;
    equipment: Item;
    principal: string;
    lender: string;
    outstanding: string;
    loanInstallment_loan: {
      id: string;
      amount: string;
      dueAt: string;
      paidAt: string | null;
    }[];
  }[];
};
const stages: Record<string, string[]> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["UNDER_REVIEW", "REJECTED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["RECEIVED"],
};
export function Page({ page }: { page: FeaturePage }) {
  return (
    <>
      <PageHeader page={page} />
      <Workspace<Desk> path="subsidies/desk">
        {(d) => (
          <>
            <Action
              title="Register subsidy application"
              path="subsidies"
              fields={[
                ["equipmentId", "Equipment", d.equipment],
                [
                  "kind",
                  "Category",
                  [
                    { id: "HARVESTER", name: "Harvester" },
                    { id: "OTHER", name: "Other" },
                  ],
                ],
                ["purchase", "Purchase cost (₹)", "money"],
                [
                  "percentage",
                  "Expected percentage (harvester example 40)",
                  "text",
                ],
                ["reference", "Claim reference"],
                ["documents", "Document references, comma separated"],
                ["appliedAt", "Application time (IST)", "datetime-local"],
              ]}
            />
            {!d.claims.length && <p>No claims.</p>}
            {d.claims.map((c) => (
              <article className="panel stack gap-2 p-4" key={c.id}>
                <h2>
                  {c.equipment.name} · {c.status}
                </h2>
                <p>
                  Expected ₹{c.amount} at {c.percentage}%
                </p>
                <p>Documents · {c.documentKeys.join(", ")}</p>
                {d.history
                  .filter((h) => h.entityId === c.id)
                  .map((h) => (
                    <p key={h.createdAt}>
                      {billDate(h.payload?.appliedAt ?? h.createdAt)} ·{" "}
                      {h.action} {h.payload?.reference}{" "}
                      {h.payload?.purchase &&
                        " · Purchase ₹" + h.payload.purchase}{" "}
                      {h.payload?.amount && " · ₹" + h.payload.amount}{" "}
                      {h.payload?.notes}
                    </p>
                  ))}
                {stages[c.status]?.map((status) => (
                  <Action
                    key={status}
                    title={"Record " + status}
                    path="subsidies/status"
                    values={{ claimId: c.id, status }}
                    fields={
                      status === "APPROVED" || status === "RECEIVED"
                        ? [
                            ["amount", "Actual amount (₹)", "money"],
                            ["notes", "Evidence"],
                          ]
                        : [["notes", "Notes"]]
                    }
                  />
                ))}
              </article>
            ))}
            <h2>Equipment loans</h2>
            <Action
              title="Add loan"
              path="loans"
              fields={[
                ["equipmentId", "Equipment", d.equipment],
                ["principal", "Principal (₹)", "money"],
                ["lender", "Lender"],
              ]}
            />
            {!d.loans.length && <p>No loans.</p>}
            {d.loans.map((l) => (
              <article key={l.id} className="panel p-4 stack gap-3">
                <h3>
                  {l.equipment.name} · {l.lender}
                </h3>
                <p>
                  Principal ₹{l.principal} · Scheduled unpaid{" "}
                  {money(l.outstanding)}
                </p>
                <Action
                  title="Schedule installment"
                  path="loans/installment"
                  values={{ loanId: l.id }}
                  fields={[
                    ["amount", "EMI (₹)", "money"],
                    ["dueAt", "Due (IST)", "datetime-local"],
                  ]}
                />
                {l.loanInstallment_loan.map((i) => (
                  <div key={i.id}>
                    <p>
                      {billDate(i.dueAt)} · ₹{i.amount} ·{" "}
                      {i.paidAt
                        ? "Paid " + billDate(i.paidAt)
                        : Date.parse(i.dueAt) < Date.now()
                          ? "Overdue"
                          : Date.parse(i.dueAt) < Date.now() + 604800000
                            ? "Due within seven days"
                            : "Scheduled"}
                    </p>
                    {!i.paidAt && (
                      <Action
                        title="Mark installment paid"
                        path="loans/pay"
                        values={{ installmentId: i.id }}
                      />
                    )}
                  </div>
                ))}
              </article>
            ))}
          </>
        )}
      </Workspace>
    </>
  );
}
