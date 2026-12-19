import { controller } from "../../lib/resources.js";
import { listSchema } from "./inventory.validation.js";
import * as service from "./inventory.service.js";

export const inventory = controller(service.listinventory, (v) =>
  listSchema.parse(v),
);
