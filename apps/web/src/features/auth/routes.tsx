import type { FeaturePage } from "./types";

export const routes = [
  {
    path: "/login",
    title: "Login",
    roles: ["OWNER", "DISPATCHER", "OPERATOR", "MECHANIC", "FARMER"],
    resource: "auth",
    description: "Sign in with your Dharti Agri Rentals account.",
    columns: ["Email", "Password"],
    action: "Sign in",
  },
  {
    path: "/profile",
    title: "My Profile",
    roles: ["OWNER", "DISPATCHER", "OPERATOR", "MECHANIC", "FARMER"],
    resource: "auth",
    description: "Review your signed-in account and role.",
    columns: ["Name", "Email", "Role"],
  },
] satisfies FeaturePage[];
