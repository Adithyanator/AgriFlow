import { controller } from "../../lib/resources.js";
import { listSchema } from "./fuel.validation.js";
import * as service from "./fuel.service.js";

export const fuel = controller(service.listfuel, (v) => listSchema.parse(v));
