import bcrypt from "bcrypt";
import type {
  Account,
  CreateUserInput,
  UpdateUserInput,
} from "@agriflow/shared";
import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";

export const listusers: Read = async () =>
  (
    await db.user.findMany({
      select: {
        id: true,
        createdAt: true,
        role: true,
        name: true,
        email: true,
        active: true,
      },
      orderBy: { createdAt: "desc" },
    })
  ).map((u) =>
    row(u, u.name, u.role, {
      Name: u.name,
      Email: u.email,
      Role: u.role,
      Access: u.active ? "Active" : "Disabled",
    }),
  );

export async function listUsersDetailed() {
  const users = await db.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      createdAt: true,
      operator_user: { select: { id: true, hourlyWage: true } },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt.toISOString(),
    operatorId: u.operator_user?.id ?? null,
    hourlyWage: u.operator_user?.hourlyWage.toString() ?? null,
  }));
}

export async function createUser(input: CreateUserInput, actor: Account) {
  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new HttpError(409, "CONFLICT", "An account with this email already exists.");
  }
  const passwordHash = await bcrypt.hash(input.password, 12);

  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        active: true,
      },
      select: { id: true, name: true, email: true, role: true, active: true },
    });

    if (input.role === "OPERATOR") {
      await tx.operator.create({
        data: {
          userId: user.id,
          hourlyWage: input.hourlyWage ?? "120.00",
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "USER_CREATED",
        entity: "User",
        entityId: user.id,
        reason: `Created ${user.role} account`,
        payload: { email: user.email, role: user.role },
      },
    });

    return user;
  });
}

export async function updateUser(
  userId: string,
  input: UpdateUserInput,
  actor: Account,
) {
  if (userId === actor.id && input.active === false) {
    throw new HttpError(
      400,
      "CANNOT_DISABLE_SELF",
      "You cannot disable your own active owner account.",
    );
  }
  if (userId === actor.id && input.role && input.role !== "OWNER") {
    throw new HttpError(
      400,
      "CANNOT_DEMOTE_SELF",
      "You cannot remove your own OWNER role.",
    );
  }

  return db.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id: userId } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "User not found.");

    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        name: input.name ?? existing.name,
        role: input.role ?? existing.role,
        active: input.active ?? existing.active,
      },
      select: { id: true, name: true, email: true, role: true, active: true },
    });

    // If disabled, immediately revoke all active sessions
    if (input.active === false) {
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    // Ensure operator profile exists when role is changed to OPERATOR
    if (input.role === "OPERATOR") {
      await tx.operator.upsert({
        where: { userId },
        update: {},
        create: { userId, hourlyWage: "120.00" },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "USER_UPDATED",
        entity: "User",
        entityId: userId,
        reason: input.reason ?? "User access updated",
        payload: {
          previous: { name: existing.name, role: existing.role, active: existing.active },
          next: { name: updated.name, role: updated.role, active: updated.active },
        },
      },
    });

    return updated;
  });
}
