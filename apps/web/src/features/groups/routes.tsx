import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/groups",
    title: "Farmer Groups",
    roles: ["OWNER", "DISPATCHER"],
    resource: "groups",
    description:
      "Review memberships and agreed service rates for group bookings.",
    columns: ["Group", "Members", "Agreed rates"],
    action: "Create group",
  },
] satisfies FeaturePage[];
