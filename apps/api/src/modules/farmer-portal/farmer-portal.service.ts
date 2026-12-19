import { db } from "../../lib/db.js";
export function profile(userId: string) {
  return db.farmer.findUnique({
    where: { userId },
    select: { id: true, name: true, village: { select: { name: true } } },
  });
}
