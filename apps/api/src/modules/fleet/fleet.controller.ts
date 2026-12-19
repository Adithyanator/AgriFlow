import { controller } from "../../lib/resources.js";
import { listSchema } from "./fleet.validation.js";
import * as service from "./fleet.service.js";

export const equipment = controller(service.listequipment, (v) =>
  listSchema.parse(v),
);
