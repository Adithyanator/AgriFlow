import { controller } from "../../lib/resources.js";
import { listSchema } from "./scheduling.validation.js";
import * as service from "./scheduling.service.js";

export const schedule = controller(service.listschedule, (v) =>
  listSchema.parse(v),
);
export const operators = controller(service.listoperators, (v) =>
  listSchema.parse(v),
);
