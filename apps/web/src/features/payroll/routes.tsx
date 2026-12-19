import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/payroll",
    title: "Operator Wages",
    roles: ["OWNER"],
    resource: "payroll",
    description: "Verify working hours, hourly wages and payment status.",
    columns: ["Operator", "Hours", "Hourly wage", "Status"],
    action: "Calculate wages",
  },
] satisfies FeaturePage[];
