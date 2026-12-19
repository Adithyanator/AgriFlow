import { controller } from "../../lib/resources.js";
import { listSchema } from "./payroll.validation.js";
import * as service from "./payroll.service.js";

export const payroll = controller(service.listpayroll, (v) =>
  listSchema.parse(v),
);
