import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/farmers",
    title: "Farmer Directory",
    roles: ["OWNER", "DISPATCHER"],
    resource: "farmers",
    description: "Find farmers by name, phone or village.",
    columns: ["Farmer", "Phone", "Village", "District"],
    action: "Register farmer>/farmers/new",
  },
  {
    path: "/farmers/new",
    title: "Register Farmer",
    roles: ["OWNER", "DISPATCHER"],
    resource: "farmers",
    description: "Create a farmer record for assisted bookings.",
    columns: ["Name", "Phone", "Village", "District"],
    action: "Save farmer",
  },
  {
    path: "/farmers/:id",
    title: "Farmer Profile",
    roles: ["OWNER", "DISPATCHER"],
    resource: "farmers",
    description:
      "Review fields, group memberships, booking history and outstanding dues.",
    columns: [
      "Farmer",
      "Phone",
      "Village",
      "District",
      "Groups",
      "Fields",
      "Bookings",
      "Outstanding",
    ],
    action: "Create booking>/bookings/new",
  },
] satisfies FeaturePage[];
