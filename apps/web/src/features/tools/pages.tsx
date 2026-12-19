import { useState } from "react";
import { Link } from "react-router-dom";
import { useAccount } from "@/features/auth/hooks";
import { Action, Workspace } from "../maintenance/Workspace";
import { PageHeader, StatusBadge } from "@/components/shared/display";
import type { FeaturePage } from "./types";
import { billDate } from "../finance/invoice-display";
import "../finance/invoice-print.css";
type Item = { id: string; name: string };
type Desk = {
  tools: (Item & { code: string; status: string })[];
  farmers: Item[];
  services: Item[];
  deposit: string;
  history: (Item & {
    status: string;
    start: string;
    due: string;
    returned: string | null;
    rate: string;
    late: string;
    deposit: string;
    conditions: string[];
    invoice?: string;
    refund?: string;
    damage: string[];
  })[];
};
export function Page({ page }: { page: FeaturePage }) {
  const owner = useAccount().role === "OWNER",
    [chosen, choose] = useState("");
  const mode = page.path.split("/").pop();
  return (
    <Workspace<Desk> path="tool-rentals/desk">
      {(d) => {
        const rows = d.history.filter((r) =>
          chosen
            ? r.id === chosen
            : mode === "overdue"
              ? r.status === "OVERDUE"
              : mode === "returns"
                ? !r.returned
                : true,
        );
        return (
          <>
            <div className="print:hidden stack gap-3">
              <PageHeader page={page} />
              <nav className="flex gap-1 flex-wrap border-b">
                {["", "rentals", "checkout", "returns", "overdue"].map((s) => {
                  const active = (s || "tools") === mode;
                  return (
                    <Link
                      key={s}
                      to={"/tools" + (s ? "/" + s : "")}
                      className={
                        "px-3.5 py-2.5 text-sm font-medium capitalize min-h-11 inline-flex items-center " +
                        (active
                          ? "border-b-2 border-primary text-primary font-semibold"
                          : "text-secondary hover:text-foreground")
                      }
                    >
                      {s || "Inventory"}
                    </Link>
                  );
                })}
              </nav>
              {mode === "tools" && (
                <>
                  {owner && (
                    <Action
                      title="Register tagged tool"
                      path="tools"
                      fields={[
                        ["code", "Tag"],
                        ["name", "Tool name"],
                        ["serviceId", "Daily service", d.services],
                      ]}
                    />
                  )}
                  <div className="grid sm:grid-cols-2 gap-3">
                    {d.tools.map((t) => (
                      <div key={t.id} className="panel p-4 stack gap-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <strong className="text-foreground">
                              {t.code}
                            </strong>
                            <p className="muted">{t.name}</p>
                          </div>
                          <StatusBadge status={t.status} />
                        </div>
                        {owner && t.status === "REPAIR" && (
                          <Action
                            title="Clear for service"
                            path={"tools/" + t.id + "/clear"}
                            fields={[["notes", "Repair verification notes"]]}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {mode === "checkout" && (
                <Action
                  title="Check out tool"
                  path="tool-rentals"
                  fields={[
                    [
                      "toolId",
                      "Available tool",
                      d.tools
                        .filter((t) => t.status === "AVAILABLE")
                        .map((t) => ({
                          id: t.id,
                          name: t.code + " · " + t.name,
                        })),
                    ],
                    ["farmerId", "Farmer", d.farmers],
                    ["checkedOutAt", "Checkout (IST)", "datetime-local"],
                    ["dueAt", "Due (IST)", "datetime-local"],
                    ["dailyRate", "Daily rent (₹)", "money"],
                    ["lateDailyRate", "Additional daily late fee (₹)", "money"],
                    ["condition", "Starting condition"],
                    ["deposit", "Security collected (₹)", "money", d.deposit],
                  ]}
                />
              )}
              {mode === "returns" && (
                <p>
                  Owner confirms the refund. Deduct repair damage only. Rent and
                  late fees are billed separately per started 24 hours.
                </p>
              )}
            </div>
            {mode !== "tools" && !rows.length && <p>No matching rentals.</p>}
            {mode !== "tools" &&
              rows.map((r) => (
                <article
                  key={r.id}
                  className="panel invoice-paper p-5 stack gap-2"
                >
                  <h2>
                    {r.name} · {r.status}
                  </h2>
                  <p>Receipt {r.id}</p>
                  <p>
                    From {billDate(r.start)} · Due {billDate(r.due)} · ₹{r.rate}
                    /day · Late ₹{r.late}/day
                  </p>
                  <p>{r.conditions.join(" · ")}</p>
                  <p>Deposit ₹{r.deposit}</p>
                  {r.returned && (
                    <p>
                      Returned {billDate(r.returned)} · Damage ₹
                      {r.damage.join(", ") || 0} · Refund ₹{r.refund ?? 0} ·{" "}
                      {r.invoice}
                    </p>
                  )}
                  {chosen ? (
                    <>
                      <button onClick={() => window.print()}>
                        Print receipt
                      </button>
                      <button onClick={() => choose("")}>Back</button>
                    </>
                  ) : (
                    <button
                      className="text-primary"
                      onClick={() => choose(r.id)}
                    >
                      View receipt
                    </button>
                  )}
                  {mode === "returns" && owner && !r.returned && (
                    <Action
                      title="Confirm return and settlement"
                      path={"tool-rentals/" + r.id + "/return"}
                      fields={[
                        ["returnedAt", "Returned (IST)", "datetime-local"],
                        ["condition", "Return condition"],
                        [
                          "state",
                          "Inspection",
                          [
                            { id: "GOOD", name: "Passed" },
                            { id: "DAMAGED", name: "Needs repair" },
                          ],
                        ],
                        ["assessment", "Assessment notes"],
                        ["damage", "Repair deduction (₹)", "money", "0"],
                        ["refund", "Refund recorded (₹)", "money", r.deposit],
                      ]}
                    />
                  )}
                </article>
              ))}
          </>
        );
      }}
    </Workspace>
  );
}
