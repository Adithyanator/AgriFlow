import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/bookings",
    title: "Booking Management",
    roles: ["OWNER", "DISPATCHER"],
    resource: "bookings",
    description: "Track rental requests from enquiry to completion.",
    columns: ["Farmer", "Service", "Requested date", "Status"],
    action: "Create booking>/bookings/new",
  },
  {
    path: "/bookings/new",
    title: "Create Booking",
    roles: ["OWNER", "DISPATCHER"],
    resource: "bookings",
    description:
      "Choose a farmer, field and service. Check group pricing before confirmation.",
    columns: [
      "Farmer",
      "Field",
      "Service",
      "Requested date",
      "Estimated acres",
      "Duration (hours)",
      "Group rate",
    ],
    action: "Confirm booking",
  },
  {
    path: "/bookings/:id",
    title: "Booking Details",
    roles: ["OWNER", "DISPATCHER"],
    resource: "bookings",
    description:
      "Review the agreed rate and status before cancellation or rescheduling.",
    columns: [
      "Farmer",
      "Field",
      "Service",
      "Group",
      "Rate",
      "Requested date",
      "Area",
      "Duration",
      "Status",
    ],
    action: "Reschedule",
  },
  {
    path: "/queue",
    title: "AgriQueue",
    roles: ["OWNER", "DISPATCHER"],
    resource: "queue",
    description:
      "Explain priority using original request time, crop urgency and weather. Audit overrides and cap waiting time.",
    columns: [
      "Farmer",
      "Requested at",
      "Urgency",
      "Weather",
      "Wait",
      "Priority",
      "Override reason",
    ],
    action: "Override priority",
  },
] satisfies FeaturePage[];
