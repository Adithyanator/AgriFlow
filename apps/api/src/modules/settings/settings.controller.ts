import { controller } from "../../lib/resources.js";
import { listSchema } from "./settings.validation.js";
import * as service from "./settings.service.js";

export const settings = controller(service.listsettings, (v) =>
  listSchema.parse(v),
);
