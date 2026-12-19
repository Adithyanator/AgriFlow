import { controller } from "../../lib/resources.js";
import { listSchema } from "./groups.validation.js";
import * as service from "./groups.service.js";

export const groups = controller(service.listgroups, (v) =>
  listSchema.parse(v),
);
