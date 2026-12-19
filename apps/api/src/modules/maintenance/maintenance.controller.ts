import { controller } from "../../lib/resources.js";
import { listSchema } from "./maintenance.validation.js";
import * as service from "./maintenance.service.js";

export const maintenance = controller(service.listmaintenance, (v) =>
  listSchema.parse(v),
);
