import type { FeatureOptions } from "@/config/pages";
import { RequestForm } from "./RequestForm";
export const options: FeatureOptions = {
  label: "Request Inbox",
  ...{},
  Form: RequestForm,
};
