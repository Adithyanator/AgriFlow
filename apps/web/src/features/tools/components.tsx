import type { FeatureOptions } from "@/config/pages";

export const options: FeatureOptions = {
  label: "Tool Inventory",
  ...{ status: { "/tools/overdue": "OVERDUE" } },
};
