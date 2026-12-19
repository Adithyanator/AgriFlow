import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/fields",
    title: "Field Management",
    roles: ["OWNER", "DISPATCHER"],
    resource: "fields",
    description:
      "Retain the original land unit and apply the district conversion rule.",
    columns: ["Field", "Farmer", "Village", "Crop", "Season", "Area", "Acres"],
    action: "Add field",
  },
] satisfies FeaturePage[];
