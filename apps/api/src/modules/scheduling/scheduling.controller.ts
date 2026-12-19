import type { RequestHandler } from "express";
import { z } from "zod";
import { id } from "@agriflow/shared";
import { controller } from "../../lib/resources.js";
import { ok } from "../../utils/http.js";
import {
  listSchema,
  allocationInput,
  scheduleRecommendSchema,
  rejectRecommendationSchema,
  operatorAvailabilitySchema,
  operatorUnavailabilitySchema,
  breakdownDisruptionSchema,
  jobCompletedEventSchema,
} from "./scheduling.validation.js";
import * as service from "./scheduling.service.js";

export const schedule = controller(service.listschedule, (v) =>
  listSchema.parse(v),
);
export const operators = controller(service.listoperators, (v) =>
  listSchema.parse(v),
);

export const board: RequestHandler = async (_req, res) => {
  ok(res, await service.getScheduleBoard());
};

export const recommend: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.recommendAllocations(scheduleRecommendSchema.parse(req.body ?? {})),
  );
};

export const confirm: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.confirmAllocation(
      allocationInput.parse(req.body),
      res.locals.account,
    ),
    {},
    201,
  );
};

export const reject: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.rejectRecommendation(
      rejectRecommendationSchema.parse(req.body),
      res.locals.account,
    ),
  );
};

export const setAvailability: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.setOperatorAvailability(
      operatorAvailabilitySchema.parse(req.body),
      res.locals.account,
    ),
    {},
    201,
  );
};

export const operatorUnavailable: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.handleOperatorUnavailability(
      operatorUnavailabilitySchema.parse(req.body),
      res.locals.account,
    ),
  );
};

const reassignSchema = z.strictObject({
  operatorId: id,
  reason: z.string().trim().min(3).max(500),
});

export const reassign: RequestHandler = async (req, res) => {
  const { operatorId, reason } = reassignSchema.parse(req.body);
  ok(
    res,
    await service.reassignOperator(
      id.parse(req.params.id),
      operatorId,
      reason,
      res.locals.account,
    ),
  );
};

export const breakdownDisruption: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.handleBreakdownDisruption(
      breakdownDisruptionSchema.parse(req.body),
      res.locals.account,
    ),
  );
};

export const jobCompleted: RequestHandler = async (req, res) => {
  ok(
    res,
    await service.handleJobCompletedRelease(
      jobCompletedEventSchema.parse(req.body),
      res.locals.account,
    ),
  );
};

export const disruptions: RequestHandler = async (_req, res) => {
  ok(res, await service.getDisruptionsOverview());
};
