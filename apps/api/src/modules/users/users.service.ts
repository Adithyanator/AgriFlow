import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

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
    })
  ).map((u) =>
    row(u, u.name, u.role, {
      Name: u.name,
      Email: u.email,
      Role: u.role,
      Access: u.active ? "Active" : "Disabled",
    }),
  );
