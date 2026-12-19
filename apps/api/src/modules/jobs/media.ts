import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { env } from "../../config/env.js";
import { missing } from "../farmers/operations.js";
// Stored keys are generated UUIDs, never caller-supplied filesystem paths.
export async function privateFile(key: string) {
  if (!/^[0-9a-f-]{36}$/i.test(key)) missing("Attachment not found.");
  try {
    return await readFile(resolve(env.UPLOAD_DIR, key));
  } catch {
    return missing("Attachment is unavailable.");
  }
}
