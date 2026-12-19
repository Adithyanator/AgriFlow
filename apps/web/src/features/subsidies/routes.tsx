import type { FeaturePage } from "./types";
export const routes = [
  {
    path: "/subsidies",
    title: "Subsidy Claims and Loans",
    roles: ["OWNER"],
    resource: "subsidies",
    description:
      "Track harvester claims, supporting documents and loan instalments.",
    columns: [
      "Machine",
      "Percentage",
      "Claim",
      "Documents",
      "Loan EMI",
      "Status",
    ],
    action: "Submit claim",
  },
] satisfies FeaturePage[];
