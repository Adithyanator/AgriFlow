import { controller } from "../../lib/resources.js";
import { listSchema } from "./dashboard.validation.js";
import * as service from "./dashboard.service.js";

export const dashboard = controller(service.listdashboard, (v) =>
  listSchema.parse(v),
);
