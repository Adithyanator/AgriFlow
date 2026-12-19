import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/requests",
    title: "Request Inbox",
    roles: ["OWNER", "DISPATCHER"],
    resource: "requests",
    description:
      "Capture calls, missed calls and WhatsApp voice notes. Prepare a Hindi acknowledgement or start a booking.",
    columns: ["Contact", "Phone", "Source", "Received", "Status"],
    action: "Capture request",
  },
] satisfies FeaturePage[];
