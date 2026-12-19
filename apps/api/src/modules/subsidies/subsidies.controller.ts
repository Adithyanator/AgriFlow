import { controller } from "../../lib/resources.js";
import { listSchema } from "./subsidies.validation.js";
import * as service from "./subsidies.service.js";

export const subsidies = controller(service.listsubsidies, (v) =>
  listSchema.parse(v),
);
export const loans = controller(service.listloans, (v) => listSchema.parse(v));
