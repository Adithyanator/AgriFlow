import type { FeatureOptions } from "@/config/pages";
import { Overview } from "./Overview";
export const options: FeatureOptions = {
  label: "Business Overview",
  ...{},
  Panel: Overview,
};
