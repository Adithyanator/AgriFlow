import { controller } from "../../lib/resources.js";
import { listSchema } from "./users.validation.js";
import * as service from "./users.service.js";

export const users = controller(service.listusers, (v) => listSchema.parse(v));
