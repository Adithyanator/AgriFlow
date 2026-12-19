import { controller } from "../../lib/resources.js";
import { listSchema } from "./notifications.validation.js";
import * as service from "./notifications.service.js";

export const notifications = controller(service.listnotifications, (v) =>
  listSchema.parse(v),
);
