import type { Response, ErrorRequestHandler } from "express";
import type { Meta, ResponseBody } from "@agriflow/shared";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { MulterError } from "multer";
export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export function ok<T>(res: Response, data: T, meta: Meta = {}, status = 200) {
  res
    .status(status)
    .json({ success: true, data, meta } satisfies ResponseBody<T>);
}
export function fail(
  res: Response,
  status: number,
  code: string,
  message: string,
  details: unknown[] = [],
) {
  res
    .status(status)
    .json({
      success: false,
      error: { code, message, details },
    } satisfies ResponseBody<never>);
}
export function pending(): never {
  throw new HttpError(
    501,
    "NOT_IMPLEMENTED",
    "This workflow is planned. No changes have been made.",
  );
}
export const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError)
    return fail(res, err.status, err.code, err.message);
  if (err instanceof ZodError)
    return fail(
      res,
      400,
      "VALIDATION_ERROR",
      "Check your input.",
      err.issues.map(({ path, message }) => ({ path, message })),
    );
  if (err instanceof MulterError && err.code === "LIMIT_UNEXPECTED_FILE")
    return fail(res, 400, "INVALID_FILE", "Unexpected upload field.");
  if (err instanceof MulterError || err?.type === "entity.too.large")
    return fail(
      res,
      413,
      "UPLOAD_LIMIT",
      "File or request exceeds the allowed limits.",
    );
  if (err?.type === "entity.parse.failed")
    return fail(res, 400, "INVALID_JSON", "Malformed JSON.");
  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    ["P2002", "P2003", "P2034", "P2004"].includes(err.code)
  )
    return fail(
      res,
      409,
      "CONFLICT",
      "Duplicate, conflicting or invalid record.",
    );
  const pgCode =
    err && typeof err === "object"
      ? (err as { code?: string; meta?: { code?: string } }).code ??
        (err as { meta?: { code?: string } }).meta?.code
      : undefined;
  if (pgCode === "23P01" || pgCode === "40001")
    return fail(
      res,
      409,
      "CONFLICT",
      "Resource is already allocated for this time interval.",
    );
  if (err instanceof Prisma.PrismaClientInitializationError)
    return fail(res, 503, "DATABASE_UNAVAILABLE", "Database unavailable.");
  console.error(err instanceof Error ? err.name : "Unexpected error");
  fail(res, 500, "INTERNAL_ERROR", "An unexpected error occurred.");
};
