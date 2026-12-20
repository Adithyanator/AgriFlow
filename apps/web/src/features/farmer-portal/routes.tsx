import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/farmer",
    title: "Farmer Dashboard",
    roles: ["FARMER"],
    resource: "khata",
    description: "Check your outstanding balance and harvest credit.",
    columns: ["Bill", "Due", "Outstanding", "Status"],
    action: "My bookings>/farmer/bookings",
  },
  {
    path: "/farmer/bookings",
    title: "My Bookings",
    roles: ["FARMER"],
    resource: "bookings",
    description: "Track your service requests and scheduled work.",
    columns: ["Field", "Service", "Requested date", "Status"],
  },
  {
    path: "/farmer/rentals",
    title: "Tools & Rentals",
    roles: ["FARMER"],
    resource: "bookings",
    description:
      "Browse available rental tools and machines, and inspect your rental details.",
    columns: ["Tool", "Status", "Due"],
  },
  {
    path: "/farmer/fields",
    title: "My Fields",
    roles: ["FARMER"],
    resource: "fields",
    description: "Check your land measurements and crops.",
    columns: ["Field", "Village", "Crop", "Season", "Area", "Acres"],
  },
  {
    path: "/farmer/invoices",
    title: "My Bills",
    roles: ["FARMER"],
    resource: "invoices",
    description: "Review your bills, due dates and outstanding amounts.",
    columns: ["Bill", "Total", "Outstanding", "Due", "Status"],
  },
  {
    path: "/farmer/payments",
    title: "My Payments",
    roles: ["FARMER"],
    resource: "payments",
    description: "Review cash and UPI receipts recorded for your account.",
    columns: ["Date", "Method", "Amount", "Status"],
  },
] satisfies FeaturePage[];
