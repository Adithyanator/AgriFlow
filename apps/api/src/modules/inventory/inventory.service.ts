import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listinventory: Read = async () =>
  (
    await db.sparePart.findMany({
      include: {
        stockMovement_part: true,
        partCompatibility_part: { include: { type: true } },
      },
    })
  ).map((p) => {
    const stock = p.stockMovement_part.reduce((n, m) => n + m.quantity, 0);
    return row(p, p.name, stock <= p.minimumStock ? "LOW" : "IN_STOCK", {
      Part: p.name,
      SKU: p.sku,
      Stock: stock,
      Minimum: p.minimumStock,
      Compatible: p.partCompatibility_part.map((c) => c.type.name).join(", "),
    });
  });
