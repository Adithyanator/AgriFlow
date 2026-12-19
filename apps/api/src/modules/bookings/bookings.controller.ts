import type { RequestHandler } from "express";
import { id } from "@agriflow/shared";
import { controller } from "../../lib/resources.js";
import { ok } from "../../utils/http.js";
import {
  listSchema,
  createBookingSchema,
  createGroupBookingSchema,
  updateBookingSchema,
  bookingNoteSchema,
  cancelBookingSchema,
  rescheduleBookingSchema,
  queueOverrideSchema,
} from "./bookings.validation.js";
import * as service from "./bookings.service.js";

export const bookings = controller(service.listbookings, (v) =>
  listSchema.parse(v),
);
export const queue = controller(service.listqueue, (v) => listSchema.parse(v));

export const options: RequestHandler = async (_req, res) => {
  ok(res, await service.getBookingOptions());
};

export const bookingDetail: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.getBookingDetails(
      id.parse(req.params.id),
      res.locals.account,
    ),
  );
};

export const create: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.createBooking(
      createBookingSchema.parse(req.body),
      res.locals.account,
    ),
    {},
    201,
  );
};

export const createGroup: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.createGroupBooking(
      createGroupBookingSchema.parse(req.body),
      res.locals.account,
    ),
    {},
    201,
  );
};

export const update: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.updateBooking(
      id.parse(req.params.id),
      updateBookingSchema.parse(req.body),
      res.locals.account,
    ),
  );
};

export const approve: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.approveBooking(id.parse(req.params.id), res.locals.account),
  );
};

export const cancel: RequestHandler = async (req, res) => {
  const { reason } = cancelBookingSchema.parse(req.body);
  ok(
    res,
    await service.cancelBooking(
      id.parse(req.params.id),
      reason,
      res.locals.account,
    ),
  );
};

export const reschedule: RequestHandler = async (req, res) => {
  const { reason, newDate } = rescheduleBookingSchema.parse(req.body);
  ok(
    res,
    await service.rescheduleBooking(
      id.parse(req.params.id),
      reason,
      res.locals.account,
      newDate,
    ),
  );
};

export const addNote: RequestHandler = async (req, res) => {
  const { note } = bookingNoteSchema.parse(req.body);
  ok(
    res,
    await service.addBookingNote(
      id.parse(req.params.id),
      note,
      res.locals.account,
    ),
    {},
    201,
  );
};

export const queueDashboard: RequestHandler = async (_req, res) => {
  ok(res, await service.getQueueDashboard());
};

export const overridePriority: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.overrideQueuePriority(
      id.parse(req.params.id),
      queueOverrideSchema.parse(req.body),
      res.locals.account,
    ),
  );
};

export const recalculate: RequestHandler = async (_req, res) => {
  ok(res, await service.triggerQueueRecalculation(res.locals.account));
};
