import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/breakdowns",
    title: "Breakdown Management",
    roles: ["OWNER", "DISPATCHER", "OPERATOR", "MECHANIC"],
    resource: "breakdowns",
    description:
      "Report faults, assign mechanics and review affected bookings before release.",
    columns: ["Machine", "Reason", "Reported", "Mechanic", "Status"],
    action: "Report breakdown",
  },
] satisfies FeaturePage[];
