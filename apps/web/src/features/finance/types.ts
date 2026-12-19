import type { PageSpec } from "@/config/pages";
export type FeaturePage = PageSpec & {
  resource: "invoices" | "payments" | "khata" | "deposits";
};
