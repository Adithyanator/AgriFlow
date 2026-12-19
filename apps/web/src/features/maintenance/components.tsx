import type { FeatureOptions } from "@/config/pages";

export const options: FeatureOptions = {
  label: "Maintenance Schedule",
  ...{ detail: { "/mechanic": "/mechanic/tasks/" } },
};
