import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/maintenance",
    title: "Maintenance Schedule",
    roles: ["OWNER", "MECHANIC"],
    resource: "maintenance",
    description:
      "Plan engine-hour service, inspect due alerts and review assigned repairs.",
    columns: ["Machine", "Engine hours", "Due hours", "Mechanic", "Status"],
    action: "Assign service",
  },
  {
    path: "/mechanic",
    title: "Mechanic Dashboard",
    roles: ["MECHANIC"],
    resource: "maintenance",
    description: "Open assigned maintenance and breakdown repairs.",
    columns: ["Machine", "Reason", "Due hours", "Status"],
  },
  {
    path: "/mechanic/tasks/:id",
    title: "Repair Task Details",
    roles: ["MECHANIC"],
    resource: "maintenance",
    description:
      "Inspect service history, record spare parts and verify return to service.",
    columns: [
      "Machine",
      "Reason",
      "Due hours",
      "Parts",
      "Service history",
      "Status",
    ],
    action: "Complete repair",
  },
] satisfies FeaturePage[];
