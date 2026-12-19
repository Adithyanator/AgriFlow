import type { FeatureOptions } from "@/config/pages";
import { JobActions } from "./JobActions";
export const options: FeatureOptions = {
  label: "All Field Jobs",
  ...{
    detail: {
      "/jobs": "/jobs/",
      "/operator": "/operator/jobs/",
      "/operator/jobs": "/operator/jobs/",
      "/operator/history": "/operator/jobs/",
    },
    status: { "/operator": "ASSIGNED", "/operator/history": "COMPLETED" },
  },
  Panel: JobActions,
};
