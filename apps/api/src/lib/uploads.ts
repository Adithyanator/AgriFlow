import multer from "multer";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { env } from "../config/env.js";
import { HttpError } from "../utils/http.js";
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 24, fieldSize: 4096 },
});
export async function saveUpload(
  file: Express.Multer.File,
  kind: "audio" | "image",
) {
  const b = file.buffer;
  const head = b.subarray(0, 4).toString("hex");
  const formats: Record<string, string> =
    kind === "audio"
      ? { "audio/ogg": "4f676753", "audio/webm": "1a45dfa3" }
      : { "image/jpeg": "ffd8ff", "image/png": "89504e47" };
  if (
    !Object.hasOwn(formats, file.mimetype) ||
    !head.startsWith(formats[file.mimetype])
  )
    throw new HttpError(
      415,
      "UNSUPPORTED_FILE",
      "Use Ogg/WebM audio or PNG/JPEG photos.",
    );
  await mkdir(env.UPLOAD_DIR, { recursive: true });
  const key = randomUUID();
  await writeFile(join(env.UPLOAD_DIR, key), b, { flag: "wx", mode: 0o600 });
  return key;
}
