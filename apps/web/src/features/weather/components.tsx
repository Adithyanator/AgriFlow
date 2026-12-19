import type { FeatureOptions } from "@/config/pages";
import { RainForm } from "./RainForm";
export const options: FeatureOptions = {
  label: "RainSync",
  ...{},
  Form: RainForm,
};
