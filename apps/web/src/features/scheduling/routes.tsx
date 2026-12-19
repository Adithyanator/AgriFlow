import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/schedule",
    title: "Scheduling Calendar",
    roles: ["OWNER", "DISPATCHER"],
    resource: "schedule",
    description:
      "Review day and week assignments, run smart scheduling recommendations, validate conflicts, and manage manual allocations.",
    columns: ["Machine", "Attachment", "Operator", "Start", "End", "Status"],
    action: "Recommend assignment",
  },
  {
    path: "/availability",
    title: "Operator Availability",
    roles: ["OWNER", "DISPATCHER"],
    resource: "operators",
    description:
      "Manage operator shifts, leave blocks, and unavailability disruptions before scheduling.",
    columns: ["Operator", "Start", "End", "Availability"],
    action: "Set availability",
  },
  {
    path: "/disruptions",
    title: "Disruptions",
    roles: ["OWNER", "DISPATCHER"],
    resource: "schedule",
    description:
      "Handle machine breakdowns and operator unavailability with automatic impact detection and reassignment proposals.",
    columns: ["Machine", "Reason", "Reported", "Status"],
    action: "Report breakdown",
  },
] satisfies FeaturePage[];
