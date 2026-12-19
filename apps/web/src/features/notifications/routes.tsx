import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/notifications",
    title: "Notification Centre",
    roles: ["OWNER", "DISPATCHER", "OPERATOR", "MECHANIC", "FARMER"],
    resource: "notifications",
    description: "Read your operational alerts and reminders.",
    columns: ["Subject", "Message", "Received", "Status"],
    action: "Mark all read",
  },
] satisfies FeaturePage[];
