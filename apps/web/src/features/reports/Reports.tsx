import { EmptyState } from "@/components/shared/states";
import type { PageSpec } from "@/config/pages";
export function Reports({ page }: { page: PageSpec }) {
  return (
    <>
      <p className="muted">{page.columns.join(" · ")}</p>
      <EmptyState
        title="Report planned"
        description="Daily, weekly and seasonal aggregation and CSV download are pending."
      />
    </>
  );
}
