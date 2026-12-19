import type { FeatureOptions } from "@/config/pages";
import { Reports } from "./Reports";
export const options: FeatureOptions = {
  label: "Business Reports",
  ...{},
  Panel: Reports,
};
