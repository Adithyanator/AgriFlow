import { StatusBadge } from "@/components/shared/display";
import type { Bill } from "./types";

const date = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
});
export const billDate = (value: string | null) =>
  value ? date.format(new Date(value)) : "—";
const rupees = new Intl.NumberFormat("en-IN");
export function money(amount: string | null) {
  if (amount === null) return "—";
  const [whole, fraction = "00"] = amount.replace(/^-/, "").split(".");
  return (
    (amount.startsWith("-") ? "−" : "") +
    "₹" +
    rupees.format(BigInt(whole)) +
    "." +
    fraction
  );
}
export function BillStatus({ bill }: { bill: Bill }) {
  return (
    <div className="flex gap-1.5 items-center flex-wrap">
      <StatusBadge status={bill.status} />
      {bill.overdue && (
        <span className="text-danger font-semibold text-xs">Overdue</span>
      )}
    </div>
  );
}
