import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/dashboard",
    title: "Business Overview",
    roles: ["OWNER"],
    resource: "dashboard",
    description:
      "Track rental income, outstanding dues and fleet availability.",
    columns: [
      "Revenue",
      "Collected",
      "Outstanding",
      "Active bookings",
      "Available",
      "Unavailable",
      "Service alerts",
    ],
    action: "Business reports>/reports",
  },
] satisfies FeaturePage[];
