import type { FeatureOptions } from "@/config/pages";

export const options: FeatureOptions = {
  label: "Equipment Fleet",
  ...{ detail: { "/fleet": "/fleet/" } },
};
