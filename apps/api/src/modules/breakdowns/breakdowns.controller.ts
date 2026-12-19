import { controller } from "../../lib/resources.js";
import { listSchema } from "./breakdowns.validation.js";
import * as service from "./breakdowns.service.js";

export const breakdowns = controller(service.listbreakdowns, (v) =>
  listSchema.parse(v),
);
