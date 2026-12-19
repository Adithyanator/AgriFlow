import type { FeatureOptions } from "@/config/pages";
import { Schedule } from "./Schedule";
export const options: FeatureOptions = {
  label: "Scheduling Calendar",
  ...{},
  Panel: Schedule,
};
