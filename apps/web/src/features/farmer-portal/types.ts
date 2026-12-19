import type { PageSpec } from "@/config/pages";
export type FeaturePage = PageSpec & {
  resource: "khata" | "bookings" | "fields" | "invoices" | "payments";
};
