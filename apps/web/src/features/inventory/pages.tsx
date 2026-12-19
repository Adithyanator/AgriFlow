import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useAccount } from "@/features/auth/hooks";
import { PageHeader } from "@/components/shared/display";
import { Action, Workspace } from "../maintenance/Workspace";
import type { FeaturePage } from "./types";
import { billDate, money } from "../finance/invoice-display";
type Item = { id: string; name: string };
type Stock = {
  types: Item[];
  tasks: (Item & { typeId: string })[];
  parts: (Item & {
    sku: string;
    minimum: number;
    quantity: number;
    types: Item[];
    history: {
      date: string;
      id: string;
      quantity: number;
      unitCost: string;
      taskId?: string;
    }[];
  })[];
};
export function Page({ page }: { page: FeaturePage }) {
  const owner = useAccount().role === "OWNER",
    [q, set] = useState(""),
    [params] = useSearchParams(),
    [low, filter] = useState(params.get("stock") === "low");
  return (
    <>
      <PageHeader page={page} />
      <Workspace<Stock> path="inventory/stock">
        {(d) => {
          const rows = d.parts.filter(
            (p) =>
              (!low || p.quantity <= p.minimum) &&
              (p.sku + " " + p.name).toLowerCase().includes(q.toLowerCase()),
          );
          return (
            <>
              {owner && (
                <Action
                  title="Register part"
                  path="inventory"
                  fields={[
                    ["sku", "SKU"],
                    ["name", "Part name"],
                    ["typeId", "Compatible type", d.types],
                    ["minimum", "Minimum quantity", "text", "0"],
                  ]}
                />
              )}
              <input
                aria-label="Search inventory"
                type="search"
                placeholder="Search SKU or name"
                value={q}
                onChange={(e) => set(e.target.value)}
              />
              <label>
                <input
                  type="checkbox"
                  checked={low}
                  onChange={(e) => filter(e.target.checked)}
                />{" "}
                Low stock only
              </label>
              {!rows.length && <p>No matching parts.</p>}
              {rows.map((p) => {
                const compatible = d.tasks.filter((t) =>
                  p.types.some((v) => v.id === t.typeId),
                );
                return (
                  <article className="panel p-4 stack gap-3" key={p.id}>
                    <h2>
                      {p.sku} · {p.name}
                    </h2>
                    <p>
                      {p.types.map((t) => t.name).join(", ")} · {p.quantity}{" "}
                      available · Minimum {p.minimum}{" "}
                      {p.quantity <= p.minimum && (
                        <strong className="text-danger">Low stock</strong>
                      )}
                    </p>
                    {owner && (
                      <Action
                        title="Receive stock"
                        path="inventory/move"
                        values={{ partId: p.id }}
                        fields={[
                          ["quantity", "Units", "int"],
                          ["unitCost", "Cost per unit (₹)", "money"],
                        ]}
                      />
                    )}
                    {compatible.length > 0 && p.quantity > 0 && (
                      <Action
                        title="Use in repair"
                        path="inventory/move"
                        values={{ partId: p.id }}
                        fields={[
                          ["taskId", "Repair", compatible],
                          ["quantity", "Units", "int"],
                        ]}
                      />
                    )}
                    <details>
                      <summary>Movements ({p.history.length})</summary>
                      {p.history.map((m) => (
                        <p key={m.id}>
                          {billDate(m.date)} · {m.quantity} ×{" "}
                          {money(m.unitCost)}{" "}
                          {m.taskId && " · Repair " + m.taskId}
                        </p>
                      ))}
                    </details>
                  </article>
                );
              })}
            </>
          );
        }}
      </Workspace>
    </>
  );
}
