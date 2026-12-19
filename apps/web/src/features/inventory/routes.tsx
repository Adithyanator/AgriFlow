import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/inventory",
    title: "Spare Parts Inventory",
    roles: ["OWNER", "MECHANIC"],
    resource: "inventory",
    description: "Track stock, low-stock alerts and repair-linked consumption.",
    columns: ["Part", "SKU", "Stock", "Minimum", "Compatible", "Status"],
    action: "Record movement",
  },
] satisfies FeaturePage[];
