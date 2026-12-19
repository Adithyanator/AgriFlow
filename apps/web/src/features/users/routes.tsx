import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/admin/users",
    title: "User Management",
    roles: ["OWNER"],
    resource: "users",
    description: "Manage staff access and portal accounts.",
    columns: ["Name", "Email", "Role", "Access"],
    action: "Invite user",
  },
] satisfies FeaturePage[];
