import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/settings",
    title: "System Settings",
    roles: ["OWNER"],
    resource: "settings",
    description:
      "Review rental assumptions, local units and tax configuration.",
    columns: ["Setting", "Value", "Description"],
    action: "Edit setting",
  },
] satisfies FeaturePage[];
