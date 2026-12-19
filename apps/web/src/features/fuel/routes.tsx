import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/fuel",
    title: "Fuel Management",
    roles: ["OWNER", "OPERATOR"],
    resource: "fuel",
    description: "Review diesel quantities and costs against field jobs.",
    columns: ["Machine", "Operator", "Litres", "Cost", "Date"],
    action: "Log diesel",
  },
] satisfies FeaturePage[];
