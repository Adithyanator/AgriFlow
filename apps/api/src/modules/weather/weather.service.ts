import type {
  Account,
  RainfallInput,
  WeatherRescheduleInput,
  WeatherRuleInput,
} from "@agriflow/shared";
import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";
import { notifyRoles } from "../notifications/notifications.service.js";
import { recalculateQueue } from "../bookings/queue-engine.js";

const DEFAULT_RAIN_THRESHOLD_MM = 100;
const DEFAULT_RAIN_WINDOW_DAYS = 7;

export async function evaluateRainImpact(params?: {
  villageId?: string;
  measuredAt?: Date;
}) {
  const [records, rules, bookings, defaultSetting] = await Promise.all([
    db.rainfallRecord.findMany({
      where: params?.villageId ? { villageId: params.villageId } : {},
      include: { village: true, recordedBy: { select: { name: true } } },
      orderBy: { measuredAt: "desc" },
      take: 100,
    }),
    db.weatherRule.findMany({ include: { crop: true } }),
    db.booking.findMany({
      where: {
        status: { in: ["REQUESTED", "QUEUED", "SCHEDULED", "RESCHEDULE_REQUIRED"] },
        ...(params?.villageId
          ? { field: { villageId: params.villageId } }
          : {}),
      },
      include: {
        service: true,
        queueEntry_booking: true,
        resourceAllocation_booking: {
          where: { status: "ACTIVE" },
          include: { equipment: true, operator: { include: { user: true } } },
        },
        field: {
          include: {
            farmer: true,
            village: true,
            crop: { include: { weatherRule_crop: true } },
          },
        },
      },
      orderBy: { requestedDate: "asc" },
    }),
    db.systemSetting.findUnique({ where: { key: "weather.defaultThresholdMm" } }),
  ]);

  const fallbackThreshold = Number(
    defaultSetting?.value ?? DEFAULT_RAIN_THRESHOLD_MM,
  );
  const impacted: Array<{
    bookingId: string;
    farmerName: string;
    villageId: string;
    villageName: string;
    fieldName: string;
    cropName: string;
    serviceName: string;
    status: string;
    requestedDate: string;
    cumulativeRainMm: number;
    thresholdMm: number;
    windowDays: number;
    fieldCondition: string;
    needsReview: boolean;
    hasActiveAllocation: boolean;
    suggestedAlternativeSlots: string[];
    originalRequestedAt: string;
  }> = [];

  for (const b of bookings) {
    const rule = b.field.crop.weatherRule_crop;
    const thresholdMm = rule ? Number(rule.thresholdMm) : fallbackThreshold;
    const windowDays = rule ? rule.windowDays : DEFAULT_RAIN_WINDOW_DAYS;
    const windowMs = windowDays * 24 * 60 * 60 * 1000;
    const refTime = params?.measuredAt?.getTime() ?? b.requestedDate.getTime();

    const matchingRecords = records.filter(
      (r) =>
        r.villageId === b.field.villageId &&
        r.measuredAt.getTime() >= refTime - windowMs &&
        r.measuredAt.getTime() <= refTime + 24 * 60 * 60 * 1000,
    );
    const cumulativeRainMm =
      Math.round(
        matchingRecords.reduce((sum, r) => sum + Number(r.millimeters), 0) * 100,
      ) / 100;

    if (cumulativeRainMm >= thresholdMm) {
      // Suggest dry alternative windows +2, +3, +4 days from requested date
      const base = b.requestedDate.getTime();
      const suggestedAlternativeSlots = [2, 3, 4].map((days) =>
        new Date(base + days * 24 * 60 * 60 * 1000).toISOString(),
      );
      const needsReview = b.status !== "RESCHEDULE_REQUIRED";
      impacted.push({
        bookingId: b.id,
        farmerName: b.field.farmer.name,
        villageId: b.field.villageId,
        villageName: b.field.village.name,
        fieldName: b.field.name,
        cropName: b.field.crop.name,
        serviceName: b.service.name,
        status: b.status,
        requestedDate: b.requestedDate.toISOString(),
        cumulativeRainMm,
        thresholdMm,
        windowDays,
        fieldCondition:
          cumulativeRainMm >= thresholdMm * 1.25
            ? "Waterlogged — heavy machine access unsafe"
            : "Wet soil — dispatcher field review required",
        needsReview,
        hasActiveAllocation: b.resourceAllocation_booking.length > 0,
        suggestedAlternativeSlots,
        originalRequestedAt:
          b.queueEntry_booking?.requestedAt.toISOString() ??
          b.createdAt.toISOString(),
      });
    }
  }

  return { records, rules, impacted, fallbackThreshold };
}

export async function record(input: RainfallInput, userId: string) {
  const created = await db.rainfallRecord.create({
    data: { ...input, recordedById: userId },
    include: { village: true },
  });

  const evaluation = await evaluateRainImpact({
    villageId: input.villageId,
    measuredAt: new Date(input.measuredAt),
  });

  if (evaluation.impacted.length > 0) {
    await db.$transaction(async (tx) => {
      // Update weatherReady flags (DO NOT auto-cancel any booking!)
      for (const item of evaluation.impacted) {
        await tx.queueEntry.updateMany({
          where: { bookingId: item.bookingId },
          data: { weatherReady: false },
        });
      }
      await recalculateQueue(tx);
      await notifyRoles(
        tx,
        ["OWNER", "DISPATCHER"],
        "RainSync weather alert",
        `${input.millimeters} mm recorded in ${created.village.name}. ${evaluation.impacted.length} booking(s) flagged for review — no booking was auto-cancelled.`,
      );
    });
  }

  return {
    id: created.id,
    thresholdExceeded: evaluation.impacted.length > 0,
    affectedCount: evaluation.impacted.length,
  };
}

export async function getWeatherOverview() {
  const [evaluation, villages, crops] = await Promise.all([
    evaluateRainImpact(),
    db.village.findMany({ orderBy: { name: "asc" } }),
    db.crop.findMany({
      include: { weatherRule_crop: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    defaultThresholdMm: evaluation.fallbackThreshold,
    records: evaluation.records.map((r) => ({
      id: r.id,
      villageId: r.villageId,
      villageName: r.village.name,
      millimeters: r.millimeters.toString(),
      measuredAt: r.measuredAt.toISOString(),
      recordedBy: r.recordedBy.name,
    })),
    rules: evaluation.rules.map((r) => ({
      id: r.id,
      cropId: r.cropId,
      cropName: r.crop.name,
      thresholdMm: r.thresholdMm.toString(),
      windowDays: r.windowDays,
    })),
    impactedBookings: evaluation.impacted,
    villages: villages.map((v) => ({ id: v.id, name: v.name })),
    crops: crops.map((c) => ({
      id: c.id,
      name: c.name,
      thresholdMm: c.weatherRule_crop?.thresholdMm.toString() ?? null,
      windowDays: c.weatherRule_crop?.windowDays ?? null,
    })),
  };
}

export async function upsertWeatherRule(
  input: WeatherRuleInput,
  actor: Account,
) {
  const crop = await db.crop.findUnique({ where: { id: input.cropId } });
  if (!crop) throw new HttpError(404, "NOT_FOUND", "Crop not found.");

  const rule = await db.weatherRule.upsert({
    where: { cropId: input.cropId },
    update: { thresholdMm: input.thresholdMm, windowDays: input.windowDays },
    create: {
      cropId: input.cropId,
      thresholdMm: input.thresholdMm,
      windowDays: input.windowDays,
    },
  });

  await db.$transaction(async (tx) => {
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "WEATHER_RULE_UPDATED",
        entity: "WeatherRule",
        entityId: rule.id,
        reason: `Threshold set to ${input.thresholdMm} mm / ${input.windowDays} days for ${crop.name}`,
        payload: input,
      },
    });
    await recalculateQueue(tx);
  });

  return {
    id: rule.id,
    cropId: rule.cropId,
    thresholdMm: rule.thresholdMm.toString(),
    windowDays: rule.windowDays,
  };
}

export async function rescheduleRainAffected(
  input: WeatherRescheduleInput,
  actor: Account,
) {
  return db.$transaction(async (tx) => {
    const bookings = await tx.booking.findMany({
      where: {
        id: { in: input.bookingIds },
        status: { in: ["REQUESTED", "QUEUED", "SCHEDULED", "RESCHEDULE_REQUIRED"] },
      },
      include: {
        field: { include: { farmer: true, village: true } },
        service: true,
        queueEntry_booking: true,
        resourceAllocation_booking: {
          where: { status: "ACTIVE" },
          include: { operator: true },
        },
      },
    });

    if (!bookings.length) {
      throw new HttpError(
        404,
        "NOT_FOUND",
        "No eligible bookings found for weather rescheduling.",
      );
    }

    const updatedIds: string[] = [];
    const notifyUsers: string[] = [];

    for (const booking of bookings) {
      updatedIds.push(booking.id);
      if (booking.field.farmer.userId) {
        notifyUsers.push(booking.field.farmer.userId);
      }

      const previousStart =
        booking.resourceAllocation_booking[0]?.scheduledStart ??
        booking.requestedDate;
      const targetDate = input.newDate
        ? new Date(input.newDate)
        : new Date(booking.requestedDate.getTime() + 2 * 24 * 60 * 60 * 1000);

      for (const alloc of booking.resourceAllocation_booking) {
        notifyUsers.push(alloc.operator.userId);
        await tx.resourceAllocation.update({
          where: { id: alloc.id },
          data: { status: "RELEASED" },
        });
        await tx.equipment.updateMany({
          where: { id: alloc.equipmentId, status: "RESERVED" },
          data: { status: "AVAILABLE" },
        });
        if (alloc.attachmentId) {
          await tx.equipment.updateMany({
            where: { id: alloc.attachmentId, status: "RESERVED" },
            data: { status: "AVAILABLE" },
          });
        }
      }

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "RESCHEDULE_REQUIRED",
          requestedDate: targetDate,
          reason: `RainSync: ${input.reason}`,
        },
      });
      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          status: "RESCHEDULE_REQUIRED",
          actorId: actor.id,
          reason: `RainSync reschedule: ${input.reason}`,
        },
      });
      await tx.rescheduleEvent.create({
        data: {
          bookingId: booking.id,
          previousStart,
          newStart: targetDate,
          reason: `RainSync: ${input.reason}`,
          actorId: actor.id,
        },
      });

      // Preserve original requestedAt timestamp in AgriQueue!
      if (booking.queueEntry_booking) {
        await tx.queueEntry.update({
          where: { id: booking.queueEntry_booking.id },
          data: { weatherReady: false },
        });
      } else {
        await tx.queueEntry.create({
          data: {
            bookingId: booking.id,
            requestedAt: booking.createdAt,
            urgency: 3,
            weatherReady: false,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "RAINSYNC_RESCHEDULED",
          entity: "Booking",
          entityId: booking.id,
          reason: input.reason,
          payload: {
            previousStart: previousStart.toISOString(),
            newStart: targetDate.toISOString(),
            preservedRequestedAt:
              booking.queueEntry_booking?.requestedAt.toISOString() ??
              booking.createdAt.toISOString(),
          },
        },
      });
    }

    await recalculateQueue(tx);

    await notifyRoles(
      tx,
      ["OWNER", "DISPATCHER"],
      "Weather disruption rescheduling",
      `${updatedIds.length} booking(s) moved to reschedule queue due to rainfall. Original queue timestamps preserved.`,
      notifyUsers,
    );

    return { rescheduledCount: updatedIds.length, bookingIds: updatedIds };
  });
}

export const listweather: Read = async () =>
  (
    await db.rainfallRecord.findMany({
      include: { village: true, recordedBy: { select: { name: true } } },
      orderBy: { measuredAt: "desc" },
    })
  ).map((r) =>
    row(r, r.village.name, "", {
      Village: r.village.name,
      Rainfall: r.millimeters + " mm",
      "Measured at": r.measuredAt.toISOString(),
      "Recorded by": r.recordedBy.name,
    }),
  );
