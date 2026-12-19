import { Prisma } from "@prisma/client";

type Decimal = Prisma.Decimal;
type ServiceInputs = {
  current: Decimal | null;
  interval: Decimal | null;
  last: Decimal | null;
  openDue: Decimal | null;
};

// "Soon" is an advisory UI threshold (10% of one interval), never a dispatch block.
export function serviceReadiness({
  current,
  interval,
  last,
  openDue,
}: ServiceInputs) {
  const since = current && last ? current.minus(last) : null;
  const due = openDue ?? (last && interval ? last.plus(interval) : null);
  const difference = current && due ? due.minus(current) : null;
  let state:
    | "NOT_APPLICABLE"
    | "UNCONFIGURED"
    | "OVERDUE"
    | "DUE"
    | "DUE_SOON"
    | "HEALTHY" = current ? "UNCONFIGURED" : "NOT_APPLICABLE";
  if (difference) {
    if (difference.isNegative()) state = "OVERDUE";
    else if (difference.isZero()) state = "DUE";
    else if (interval && difference.lte(interval.div(10))) state = "DUE_SOON";
    else state = "HEALTHY";
  }
  return {
    state,
    intervalHours: interval?.toFixed() ?? null,
    lastServiceHours: last?.toFixed() ?? null,
    hoursSinceService: since?.toFixed() ?? null,
    dueHours: due?.toFixed() ?? null,
    remainingHours: difference
      ? Prisma.Decimal.max(0, difference).toFixed()
      : null,
    overdueHours: difference
      ? Prisma.Decimal.max(0, difference.neg()).toFixed()
      : null,
  };
}
