import { controller } from "../../lib/resources.js";
import { listSchema } from "./finance.validation.js";
import * as service from "./finance.service.js";

export const invoices = controller(service.listinvoices, (v) =>
  listSchema.parse(v),
);
export const payments = controller(service.listpayments, (v) =>
  listSchema.parse(v),
);
export const khata = controller(service.listkhata, (v) => listSchema.parse(v));
export const deposits = controller(service.listdeposits, (v) =>
  listSchema.parse(v),
);
