import { ResponsiveContainer } from "recharts";
import type { ReactElement } from "react";
export function ChartContainer({
  children,
  label,
}: {
  children: ReactElement;
  label: string;
}) {
  return (
    <div className="h-52 w-full min-w-0" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}
