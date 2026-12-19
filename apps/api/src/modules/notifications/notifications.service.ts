import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listnotifications: Read = async (actor) =>
  (await db.notification.findMany({ where: { userId: actor.id } })).map((n) =>
    row(n, n.title, n.readAt ? "READ" : "UNREAD", {
      Subject: n.title,
      Message: n.message,
      Received: n.createdAt.toISOString(),
    }),
  );
