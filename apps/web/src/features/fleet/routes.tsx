import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/fleet",
    title: "Equipment Fleet",
    roles: ["OWNER", "DISPATCHER", "MECHANIC"],
    resource: "equipment",
    description: "Manage machines, attachments and service readiness.",
    columns: [
      "Code",
      "Equipment",
      "Type",
      "Rental rate",
      "Engine hours",
      "Status",
    ],
    action: "Add Equipment",
  },
  {
    path: "/fleet/:id",
    title: "Equipment Details",
    roles: ["OWNER", "DISPATCHER", "MECHANIC"],
    resource: "equipment",
    description:
      "Review equipment specifications, compatibility and maintenance.",
    columns: ["Code", "Registration", "Type", "Status"],
  },
] satisfies FeaturePage[];
