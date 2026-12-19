import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import type { Account, LoginInput } from "@agriflow/shared";
import { env } from "../../config/env.js";
import { db } from "../../lib/db.js";
import { HttpError } from "../../utils/http.js";
export const ttl = 8 * 60 * 60;
const fields = { id: true, name: true, email: true, role: true } as const;
const invalid = () =>
  new HttpError(401, "UNAUTHENTICATED", "Please sign in again.");
const fallbackHash = bcrypt.hash("unused", 12);
export async function login({ email, password }: LoginInput) {
  const user = await db.user.findUnique({
    where: { email },
    select: { ...fields, passwordHash: true, active: true },
  });
  const matches = await bcrypt.compare(
    password,
    user?.passwordHash ?? (await fallbackHash),
  );
  if (!user?.active || !matches)
    throw new HttpError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password.",
    );
  const { id, name, role } = user;
  const session = await db.session.create({
    data: { userId: id, expiresAt: new Date(Date.now() + ttl * 1000) },
  });
  return {
    account: { id, name, email, role } satisfies Account,
    token: jwt.sign({ sid: session.id }, env.JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: ttl,
      issuer: "agriflow",
      subject: id,
    }),
  };
}
export async function authenticate(token: unknown) {
  if (typeof token !== "string") throw invalid();
  let payload;
  try {
    payload = z
      .object({ sid: z.uuid(), sub: z.uuid() })
      .parse(
        jwt.verify(token, env.JWT_SECRET, {
          algorithms: ["HS256"],
          issuer: "agriflow",
        }),
      );
  } catch {
    throw invalid();
  }
  const session = await db.session.findFirst({
    where: {
      id: payload.sid,
      userId: payload.sub,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { active: true },
    },
    select: { user: { select: fields }, id: true },
  });
  if (!session) throw invalid();
  return session;
}
export async function revoke(id: string) {
  await db.session.update({ where: { id }, data: { revokedAt: new Date() } });
}
