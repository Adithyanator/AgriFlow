import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/fleet",
    title: "Equipment Fleet",
    roles: ["OWNER", "DISPATCHER", "MECHANIC"],
    resource: "equipment",
    description:
      "Check machine availability, attachments and current engine hours.",
    columns: ["Machine", "Registration", "Type", "Engine hours", "Status"],
    action: "Add machine",
  },
  {
    path: "/fleet/:id",
    title: "Machine Details",
    roles: ["OWNER", "DISPATCHER", "MECHANIC"],
    resource: "equipment",
    description:
      "Inspect compatibility, rental rates and service history. Owners can review revenue and operating costs.",
    columns: [
      "Machine",
      "Registration",
      "Type",
      "Engine hours",
      "Attachments",
      "Service history",
      "Rates",
      "Revenue",
      "Costs",
      "Status",
    ],
    action: "Schedule service",
  },
] satisfies FeaturePage[];
