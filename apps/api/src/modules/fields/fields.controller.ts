import { controller } from "../../lib/resources.js";
import { listSchema } from "./fields.validation.js";
import * as service from "./fields.service.js";

export const fields = controller(service.listfields, (v) =>
  listSchema.parse(v),
);
