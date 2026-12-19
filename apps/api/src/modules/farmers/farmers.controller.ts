import { controller } from "../../lib/resources.js";
import { listSchema } from "./farmers.validation.js";
import * as service from "./farmers.service.js";

export const farmers = controller(service.listfarmers, (v) =>
  listSchema.parse(v),
);
export const villages = controller(service.listvillages, (v) =>
  listSchema.parse(v),
);
