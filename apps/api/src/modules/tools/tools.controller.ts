import { controller } from "../../lib/resources.js";
import { listSchema } from "./tools.validation.js";
import * as service from "./tools.service.js";

export const tools = controller(service.listtools, (v) => listSchema.parse(v));
export const toolrentals = controller(service.listtoolrentals, (v) =>
  listSchema.parse(v),
);
