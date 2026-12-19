import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listtools: Read = async () =>
  (await db.tool.findMany()).map((t) =>
    row(t, t.name, t.status, { Tool: t.name, Code: t.code }),
  );
export const listtoolrentals: Read = async () =>
  (
    await db.toolRental.findMany({
      include: { tool: true, farmer: true, deposit_rental: true },
    })
  ).map((r) =>
    row(r, r.tool.name, r.status, {
      Tool: r.tool.name,
      Holder: r.farmer.name,
      Due: r.dueAt.toISOString(),
      Deposit: r.deposit_rental ? "₹" + r.deposit_rental.amount : undefined,
    }),
  );
