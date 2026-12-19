import type { Prisma } from "@prisma/client";
import type { Account } from "@agriflow/shared";
import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";

type DbClient = Prisma.TransactionClient | typeof db;

export const listnotifications: Read = async (actor) =>
  (
    await db.notification.findMany({
      where: { userId: actor.id },
      orderBy: { createdAt: "desc" },
    })
  ).map((n) =>
    row(n, n.title, n.readAt ? "READ" : "UNREAD", {
      Subject: n.title,
      Message: n.message,
      Received: n.createdAt.toISOString(),
    }),
  );

export async function listMyNotifications(actor: Account) {
  const items = await db.notification.findMany({
    where: { userId: actor.id },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return {
    items: items.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    })),
    unreadCount: items.filter((n) => !n.readAt).length,
  };
}

export async function markNotificationRead(id: string, actor: Account) {
  const existing = await db.notification.findFirst({
    where: { id, userId: actor.id },
  });
  if (!existing)
    throw new HttpError(404, "NOT_FOUND", "Notification not found.");
  return db.notification.update({
    where: { id },
    data: { readAt: existing.readAt ?? new Date() },
    select: { id: true, readAt: true },
  });
}

export async function markAllNotificationsRead(actor: Account) {
  const result = await db.notification.updateMany({
    where: { userId: actor.id, readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: result.count };
}

export async function notifyUser(
  tx: DbClient,
  userId: string,
  title: string,
  message: string,
) {
  return tx.notification.create({
    data: { userId, title, message },
    select: { id: true },
  });
}

export async function notifyRoles(
  tx: DbClient,
  roles: Array<"OWNER" | "DISPATCHER" | "OPERATOR" | "MECHANIC" | "FARMER">,
  title: string,
  message: string,
  extraUserIds: string[] = [],
) {
  const users = await tx.user.findMany({
    where: { active: true, role: { in: roles } },
    select: { id: true },
  });
  const ids = [...new Set([...users.map((u) => u.id), ...extraUserIds])];
  if (!ids.length) return;
  await tx.notification.createMany({
    data: ids.map((userId) => ({ userId, title, message })),
  });
}
