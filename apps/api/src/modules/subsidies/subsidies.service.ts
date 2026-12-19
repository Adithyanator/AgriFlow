import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listsubsidies: Read = async () =>
  (
    await db.subsidyClaim.findMany({
      include: {
        equipment: {
          include: {
            loan_equipment: { include: { loanInstallment_loan: true } },
          },
        },
      },
    })
  ).map((c) =>
    row(c, c.equipment.name, c.status, {
      Machine: c.equipment.name,
      Percentage: c.percentage + "%",
      Claim: "₹" + c.amount,
      Documents: c.documentKeys.length,
      "Loan EMI": c.equipment.loan_equipment
        .flatMap((l) => l.loanInstallment_loan.map((i) => "₹" + i.amount))
        .join(", "),
    }),
  );
export const listloans: Read = async () =>
  (await db.loan.findMany({ include: { equipment: true } })).map((l) =>
    row(l, l.equipment.name, l.status, {
      Machine: l.equipment.name,
      Lender: l.lender,
      Principal: "₹" + l.principal,
    }),
  );
