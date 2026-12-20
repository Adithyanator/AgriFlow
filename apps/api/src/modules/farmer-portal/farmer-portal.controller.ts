import type { RequestHandler } from "express";
import { z } from "zod";
import { id } from "@agriflow/shared";
import { ok, HttpError } from "../../utils/http.js";
import { db } from "../../lib/db.js";
import { accountId } from "./farmer-portal.validation.js";
import { profile } from "./farmer-portal.service.js";
import { Money, invoiceTotals, billingPolicy } from "../finance/invoice-math.js";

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

export const summary: RequestHandler = async (_req, res) => {
  requireFarmer(res.locals.account.role);
  const farmer = await linkedFarmer(res.locals.account.id);
  const [invoices, settings] = await Promise.all([
    db.invoice.findMany({
      where: {
        farmerId: farmer.id,
        status: { in: ["ISSUED", "PARTIALLY_PAID", "PAID"] },
      },
      include: {
        invoiceLine_invoice: true,
        paymentAllocation_invoice: {
          where: { payment: { status: "POSTED" } },
        },
      },
    }),
    db.systemSetting.findMany(),
  ]);
  const { taxPercent } = billingPolicy(settings);
  let billed = new Money(0);
  let collected = new Money(0);
  let outstanding = new Money(0);
  let overdue = new Money(0);
  const now = new Date();
  for (const inv of invoices) {
    const totals = invoiceTotals(
      inv.invoiceLine_invoice,
      taxPercent,
      inv.paymentAllocation_invoice,
    );
    billed = billed.plus(totals.total);
    collected = collected.plus(totals.collected);
    outstanding = outstanding.plus(totals.outstanding);
    if (
      inv.dueAt &&
      inv.dueAt < now &&
      new Money(totals.outstanding).gt(0)
    ) {
      overdue = overdue.plus(totals.outstanding);
    }
  }
  ok(res, {
    billed: billed.toFixed(2),
    collected: collected.toFixed(2),
    outstanding: outstanding.toFixed(2),
    overdue: overdue.toFixed(2),
  });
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
      select: {
        id: true,
        status: true,
        receivedAt: true,
        requestedDate: true,
        notes: true,
        fieldId: true,
        serviceId: true,
        requestedField: { select: { name: true } },
        requestedService: { select: { name: true } },
        booking_enquiry: { select: { id: true, status: true } },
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
  const record = await db.$transaction(async (tx) => {
    const enquiry = await tx.enquiry.create({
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
    const staff = await tx.user.findMany({
      where: { role: { in: ["OWNER", "DISPATCHER"] }, active: true },
      select: { id: true },
    });
    await tx.notification.createMany({
      data: [
        {
          userId: res.locals.account.id,
          title: "Booking request submitted",
          message: `Request for ${service.name} on ${field.name} has been sent to the rental office.`,
        },
        ...staff.map((u) => ({
          userId: u.id,
          title: "New farmer booking request",
          message: `${farmer.name} requested ${service.name} for ${field.name}.`,
        })),
      ],
    });
    return enquiry;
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

export const updateRequest: RequestHandler = async (req, res) => {
  requireFarmer(res.locals.account.role);
  const farmer = await linkedFarmer(res.locals.account.id);
  const requestId = id.parse(req.params.id);
  const input = requestInput.parse(req.body);
  const existing = await db.enquiry.findFirst({
    where: { id: requestId, farmerId: farmer.id },
    include: { booking_enquiry: { select: { id: true } } },
  });
  if (!existing)
    throw new HttpError(404, "NOT_FOUND", "Booking request not found.");
  if (existing.status !== "PENDING" || existing.booking_enquiry)
    throw new HttpError(
      409,
      "CONFLICT",
      "Processed requests cannot be edited.",
    );
  const field = await db.field.findUnique({ where: { id: input.fieldId } });
  if (!field || field.farmerId !== farmer.id || !field.active)
    throw new HttpError(409, "CONFLICT", "Choose one of your active fields.");
  const service = await db.rentalService.findUnique({
    where: { id: input.serviceId },
  });
  if (!service) throw new HttpError(404, "NOT_FOUND", "Service not found.");
  const updated = await db.enquiry.update({
    where: { id: existing.id },
    data: {
      fieldId: field.id,
      serviceId: service.id,
      requestedDate: input.requestedDate
        ? new Date(input.requestedDate + "T03:30:00Z")
        : null,
      notes: input.notes,
    },
  });
  ok(res, { id: updated.id });
};

export const deleteRequest: RequestHandler = async (req, res) => {
  requireFarmer(res.locals.account.role);
  const farmer = await linkedFarmer(res.locals.account.id);
  const requestId = id.parse(req.params.id);
  const existing = await db.enquiry.findFirst({
    where: { id: requestId, farmerId: farmer.id },
    include: { booking_enquiry: { select: { id: true } } },
  });
  if (!existing)
    throw new HttpError(404, "NOT_FOUND", "Booking request not found.");
  if (existing.status !== "PENDING" || existing.booking_enquiry)
    throw new HttpError(
      409,
      "CONFLICT",
      "Processed requests cannot be deleted.",
    );
  await db.$transaction([
    db.enquiryAttachment.deleteMany({ where: { enquiryId: existing.id } }),
    db.enquiry.delete({ where: { id: existing.id } }),
  ]);
  ok(res, { deleted: true });
};

export const rentalsCatalog: RequestHandler = async (_req, res) => {
  requireFarmer(res.locals.account.role);
  const farmer = await linkedFarmer(res.locals.account.id);
  const [tools, equipment, myRentals, depositSetting] = await Promise.all([
    db.tool.findMany({
      where: { status: "AVAILABLE" },
      include: {
        service: {
          include: {
            rentalRate_service: {
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        },
      },
      orderBy: { code: "asc" },
    }),
    db.equipment.findMany({
      where: { status: "AVAILABLE" },
      include: {
        type: {
          include: {
            service: {
              include: {
                rentalRate_service: {
                  orderBy: { validFrom: "desc" },
                  take: 1,
                },
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    db.toolRental.findMany({
      where: { farmerId: farmer.id },
      include: {
        tool: true,
        deposit_rental: { include: { refund_deposit: true } },
        damageAssessment_rental: true,
        toolConditionRecord_rental: true,
        invoiceLine_rental: {
          include: { invoice: { select: { id: true, number: true, status: true } } },
        },
      },
      orderBy: { checkedOutAt: "desc" },
    }),
    db.systemSetting.findUnique({ where: { key: "tool.deposit" } }),
  ]);

  ok(res, {
    deposit: String(depositSetting?.value ?? "1000"),
    availableTools: tools.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      serviceName: t.service.name,
      dailyRate: t.service.rentalRate_service[0]?.amount.toFixed(2) ?? null,
    })),
    availableEquipment: equipment.map((e) => ({
      id: e.id,
      name: e.name,
      registration: e.registration,
      typeName: e.type.name,
      isAttachment: e.isAttachment,
      rate: e.type.service?.rentalRate_service[0]
        ? {
            amount: e.type.service.rentalRate_service[0].amount.toFixed(2),
            unit: e.type.service.unit,
          }
        : null,
    })),
    myRentals: myRentals.map((r) => ({
      id: r.id,
      toolCode: r.tool.code,
      toolName: r.tool.name,
      status: !r.returnedAt && r.dueAt < new Date() ? "OVERDUE" : r.status,
      checkedOutAt: r.checkedOutAt,
      dueAt: r.dueAt,
      returnedAt: r.returnedAt,
      dailyRate: r.dailyRate.toFixed(2),
      lateDailyRate: r.lateDailyRate.toFixed(2),
      deposit: r.deposit_rental?.amount.toFixed(2) ?? null,
      depositStatus: r.deposit_rental?.status ?? null,
      refund: r.deposit_rental?.refund_deposit?.amount.toFixed(2) ?? null,
      damage: r.damageAssessment_rental.map((d) => ({
        amount: d.amount.toFixed(2),
        reason: d.reason,
      })),
      conditions: r.toolConditionRecord_rental.map((c) => ({
        stage: c.stage,
        condition: c.condition,
      })),
      invoice: r.invoiceLine_rental?.invoice ?? null,
    })),
  });
};
