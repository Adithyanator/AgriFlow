import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { env } from "../../config/env.js";
import { saveUpload } from "../../lib/uploads.js";
import type { z } from "zod";
import { enquirySchema } from "./requests.validation.js";
import { conflict, missing } from "../farmers/operations.js";
export async function capture(
  input: z.infer<typeof enquirySchema>,
  userId: string,
  file?: Express.Multer.File,
) {
  if (
    input.farmerId &&
    !(await db.farmer.findUnique({
      where: { id: input.farmerId, active: true },
    }))
  )
    missing("Active farmer not found.");
  if (input.fieldId) {
    const field = await db.field.findUnique({ where: { id: input.fieldId } });
    if (!field || field.farmerId !== input.farmerId || !field.active)
      conflict("Choose an active field belonging to the selected farmer.");
  }
  if (
    input.serviceId &&
    !(await db.rentalService.findUnique({ where: { id: input.serviceId } }))
  )
    missing("Service not found.");
  if (
    input.villageId &&
    !(await db.village.findUnique({ where: { id: input.villageId } }))
  )
    missing("Village not found.");
  const key = file ? await saveUpload(file, "audio") : undefined;
  try {
    const record = await db.enquiry.create({
      data: {
        ...input,
        receivedAt: new Date(),
        capturedById: userId,
        enquiryAttachment_enquiry: key
          ? { create: { storageKey: key, mimeType: file!.mimetype } }
          : undefined,
      },
    });
    return {
      id: record.id,
      message:
        "नमस्ते " +
        record.contactName +
        " जी, आपका अनुरोध दर्ज हुआ है। बुकिंग की पुष्टि अलग से की जाएगी।",
    };
  } catch (error) {
    if (key) await unlink(join(env.UPLOAD_DIR, key)).catch(() => undefined);
    throw error;
  }
}
export const listrequests: Read = async () =>
  (
    await db.enquiry.findMany({ include: { enquiryAttachment_enquiry: true } })
  ).map((e) =>
    row(e, e.contactName, e.status, {
      Contact: e.contactName,
      Phone: e.phone,
      Source: e.source,
      Received: e.receivedAt.toISOString(),
      Notes: e.notes,
      Audio: e.enquiryAttachment_enquiry.length,
      Callback: e.callbackRequired ? "Required" : "No",
    }),
  );
