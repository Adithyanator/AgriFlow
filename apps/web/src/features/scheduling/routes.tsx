import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/schedule",
    title: "Scheduling Calendar",
    roles: ["OWNER", "DISPATCHER"],
    resource: "schedule",
    description:
      "Review day and week assignments, travel buffers, machine and attachment conflicts, rain and breakdowns.",
    columns: ["Machine", "Attachment", "Operator", "Start", "End", "Status"],
    action: "Recommend assignment",
  },
  {
    path: "/availability",
    title: "Operator Availability",
    roles: ["OWNER", "DISPATCHER"],
    resource: "operators",
    description: "Review operator shifts and exceptions before scheduling.",
    columns: ["Operator", "Start", "End", "Availability"],
    action: "Set availability",
  },
] satisfies FeaturePage[];
