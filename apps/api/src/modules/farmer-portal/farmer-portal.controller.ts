import type { RequestHandler } from "express";
import { z } from "zod";
import { id } from "@agriflow/shared";
import { ok, HttpError } from "../../utils/http.js";
import { db } from "../../lib/db.js";
import { accountId } from "./farmer-portal.validation.js";
import { profile } from "./farmer-portal.service.js";

function requireFarmer(role: string) {
  if (role !== "FARMER")
    throw new HttpError(403, "FORBIDDEN", "Farmer account required.");
}

async function linkedFarmer(userId: string) {
  const farmer = await db.farmer.findFirst({
    where: { userId: accountId.parse(userId), active: true },
  });
  if (!farmer) throw new HttpError(404, "NOT_FOUND", "No linked farmer.");
  return farmer;
}

export const self: RequestHandler = async (_req, res) => {
  requireFarmer(res.locals.account.role);
  const result = await profile(accountId.parse(res.locals.account.id));
  if (!result) throw new HttpError(404, "NOT_FOUND", "No linked farmer.");
  ok(res, result);
};

export const bookingOptions: RequestHandler = async (_req, res) => {
  requireFarmer(res.locals.account.role);
  const farmer = await linkedFarmer(res.locals.account.id);
  const [fields, services, requests] = await Promise.all([
    db.field.findMany({
      where: { farmerId: farmer.id, active: true },
      select: { id: true, name: true, village: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
    db.rentalService.findMany({
      select: { id: true, name: true, unit: true },
      orderBy: { name: "asc" },
    }),
    db.enquiry.findMany({
      where: { farmerId: farmer.id },
      include: {
        requestedField: { select: { name: true } },
        requestedService: { select: { name: true } },
      },
      orderBy: { receivedAt: "desc" },
      take: 10,
    }),
  ]);
  ok(res, { fields, services, requests });
};

const requestInput = z.strictObject({
  fieldId: id,
  serviceId: id,
  requestedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  notes: z.string().trim().min(3).max(500),
});

export const createRequest: RequestHandler = async (req, res) => {
  requireFarmer(res.locals.account.role);
  const farmer = await linkedFarmer(res.locals.account.id);
  const input = requestInput.parse(req.body);
  const field = await db.field.findUnique({ where: { id: input.fieldId } });
  if (!field || field.farmerId !== farmer.id || !field.active)
    throw new HttpError(
      409,
      "CONFLICT",
      "Choose one of your active fields.",
    );
  const service = await db.rentalService.findUnique({
    where: { id: input.serviceId },
  });
  if (!service) throw new HttpError(404, "NOT_FOUND", "Service not found.");
  const record = await db.enquiry.create({
    data: {
      farmerId: farmer.id,
      villageId: farmer.villageId,
      fieldId: field.id,
      serviceId: service.id,
      contactName: farmer.name,
      phone: farmer.phone,
      source: "CALL",
      receivedAt: new Date(),
      capturedById: res.locals.account.id,
      requestedDate: input.requestedDate
        ? new Date(input.requestedDate + "T03:30:00Z")
        : undefined,
      notes: input.notes,
    },
  });
  ok(
    res,
    {
      id: record.id,
      message:
        "नमस्ते " +
        farmer.name +
        " जी, आपका अनुरोध दर्ज हुआ है। बुकिंग की पुष्टि अलग से की जाएगी।",
    },
    {},
    201,
  );
};
