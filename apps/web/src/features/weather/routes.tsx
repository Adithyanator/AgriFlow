import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/weather",
    title: "RainSync",
    roles: ["OWNER", "DISPATCHER"],
    resource: "weather",
    description:
      "Record village rainfall manually. Compare crop thresholds and review affected bookings for rescheduling.",
    columns: ["Village", "Rainfall", "Measured at", "Recorded by"],
    action: "Record rainfall",
  },
] satisfies FeaturePage[];
