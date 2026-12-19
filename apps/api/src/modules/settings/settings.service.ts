import type { Read } from "../../lib/resources.js";
import { row } from "../../lib/resources.js";
import { db } from "../../lib/db.js";

export const listsettings: Read = async () =>
  (await db.systemSetting.findMany()).map((s) =>
    row(s, s.key, "", {
      Setting: s.key,
      Value: JSON.stringify(s.value),
      Description: s.description,
    }),
  );
