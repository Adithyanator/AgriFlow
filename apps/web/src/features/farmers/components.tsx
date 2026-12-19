import type { FeatureOptions } from "@/config/pages";

export const options: FeatureOptions = {
  label: "Farmer Directory",
  ...{ detail: { "/farmers": "/farmers/" } },
};
