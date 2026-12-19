import { controller } from "../../lib/resources.js";
import { listSchema } from "./reports.validation.js";
import * as service from "./reports.service.js";

export const reports = controller(service.listreports, (v) =>
  listSchema.parse(v),
);
