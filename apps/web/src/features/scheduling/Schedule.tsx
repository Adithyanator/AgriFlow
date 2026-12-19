import { lazy, Suspense } from "react";
import type { Row } from "@agriflow/shared";
import type { PageSpec } from "@/config/pages";
import { LoadingSkeleton } from "@/components/shared/states";
const Calendar = lazy(() =>
  import("@/components/shared/CalendarContainer").then((m) => ({
    default: m.CalendarContainer,
  })),
);
export function Schedule({ rows, page }: { rows: Row[]; page: PageSpec }) {
  return page.resource === "schedule" ? (
    <Suspense fallback={<LoadingSkeleton />}>
      <Calendar rows={rows} />
    </Suspense>
  ) : null;
}
