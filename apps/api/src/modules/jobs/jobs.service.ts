import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listjobs: Read = async (actor) =>
  (
    await db.job.findMany({
      where:
        actor.role === "OPERATOR"
          ? { allocation: { operator: { userId: actor.id } } }
          : {},
      include: {
        allocation: {
          include: {
            booking: { include: { service: true, field: { include: { farmer: true, village: true } } } },
            equipment: true,
            attachment: true,
            operator: { include: { user: true } },
          },
        },
        jobDowntime_job: true,
        fuelLog_job: true,
        jobPhoto_job: true,
        farmerConfirmation_job: true,
      },
    })
  ).map((j) => {
    const a = j.allocation,
      f = a.booking.field;
    return row(j, f.farmer.name, j.status, {
      Farmer: f.farmer.name,
      Field: f.name,
      Village: f.village.name,
      Service: a.booking.service.name,
      "Estimated acres": a.booking.estimatedArea.toString(),
      "Estimated hours": a.booking.estimatedDuration.toString(),
      Started: j.startedAt?.toISOString(),
      Finished: j.finishedAt?.toISOString(),
      "Working hours": j.operatorWorkingHours?.toString(),
      Machine: a.equipment.name,
      Attachment: a.attachment?.name,
      Operator: a.operator.user.name,
      Start: a.scheduledStart.toISOString(),
      "Start meter": j.startMeter?.toString(),
      "End meter": j.endMeter?.toString(),
      Area: j.actualArea?.toString(),
      Downtime: j.jobDowntime_job.length + " stops",
      Diesel: j.fuelLog_job.map((v) => v.liters + " L").join(", "),
      Photo: j.jobPhoto_job.length,
      Confirmation:
        j.farmerConfirmation_job?.status === "DISPUTED"
          ? "Disputed"
          : j.farmerConfirmation_job
            ? "Acknowledged"
            : "Pending",
    });
  });

import { unlink } from "node:fs/promises";
import { join } from "node:path";
import type { Account } from "@agriflow/shared";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http.js";
import { saveUpload } from "../../lib/uploads.js";
export async function savePhoto(
  jobId: string,
  actor: Account,
  file: Express.Multer.File,
) {
  const key = await saveUpload(file, "image");
  try {
    return await db.$transaction(
      async (tx) => {
        const job = await tx.job.findFirst({
          where: {
            id: jobId,
            ...(actor.role === "OWNER"
              ? {}
              : { allocation: { operator: { userId: actor.id } } }),
          },
        });
        if (!job) throw new HttpError(404, "NOT_FOUND", "Job not found.");
        if (
          job.status === "COMPLETED" ||
          job.status === "AWAITING_CONFIRMATION"
        )
          throw new HttpError(409, "CONFLICT", "This job is closed.");
        return tx.jobPhoto.create({
          data: { jobId, storageKey: key },
          select: { id: true },
        });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    await unlink(join(env.UPLOAD_DIR, key)).catch(() => undefined);
    throw error;
  }
}
