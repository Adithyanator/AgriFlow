import type { FeatureOptions } from "@/config/pages";

export const options: FeatureOptions = {
  label: "Finance Overview",
  ...{
    detail: {
      "/finance/invoices": "/finance/invoices/",
      "/finance": "/finance/invoices/",
    },
  },
};
