import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/reports",
    title: "Business Reports",
    roles: ["OWNER"],
    resource: "reports",
    description: "Choose a machine, village or utilization report.",
    columns: ["Report", "Scope"],
    action: "Export CSV",
  },
  {
    path: "/reports/machines",
    title: "Machine Profitability",
    roles: ["OWNER"],
    resource: "reports",
    description: "Compare rental revenue, running costs and contribution.",
    columns: ["Machine", "Revenue", "Running costs", "Contribution"],
    action: "Export CSV",
  },
  {
    path: "/reports/villages",
    title: "Village-wise Dues",
    roles: ["OWNER"],
    resource: "reports",
    description:
      "Review outstanding amounts by village for collection planning.",
    columns: ["Village", "Farmers", "Outstanding"],
    action: "Export CSV",
  },
  {
    path: "/reports/utilization",
    title: "Equipment Utilization",
    roles: ["OWNER"],
    resource: "reports",
    description: "Compare operating hours against available hours.",
    columns: ["Machine", "Operating hours", "Available hours", "Utilization"],
    action: "Export CSV",
  },
] satisfies FeaturePage[];
