import { controller } from "../../lib/resources.js";
import { listSchema } from "./bookings.validation.js";
import * as service from "./bookings.service.js";

export const bookings = controller(service.listbookings, (v) =>
  listSchema.parse(v),
);
export const queue = controller(service.listqueue, (v) => listSchema.parse(v));
