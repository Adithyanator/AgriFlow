import { Router, type RequestHandler } from "express";
import type { Account, Row, Resource, ListQuery } from "@agriflow/shared";
import { id } from "@agriflow/shared";
import { authorize } from "../middleware/auth.js";
import { HttpError, ok, pending } from "../utils/http.js";
export function row(
  record: { id: string; createdAt: Date },
  title: string,
  status: string,
  values: Record<string, string | number | null | undefined>,
): Row {
  return {
    id: record.id,
    title,
    status,
    createdAt: record.createdAt.toISOString(),
    values: Object.fromEntries(
      Object.entries({ ...values, Status: status }).map(([k, v]) => [
        k,
        String(v ?? "—"),
      ]),
    ),
  };
}
export type Read = (actor: Account) => Promise<Row[]>;
export function controller(
  read: Read,
  parse: (input: unknown) => ListQuery,
): RequestHandler {
  return async (req, res) => {
    const query = parse(req.query);
    const key = req.params.id ? id.parse(req.params.id) : undefined;
    const rows = await read(res.locals.account);
    if (key) {
      const result = rows.find((r) => r.id === key);
      if (!result) throw new HttpError(404, "NOT_FOUND", "Record not found.");
      return ok(res, result);
    }
    const matches = rows.filter(
      (r) =>
        (!query.status || query.status === r.status) &&
        [r.title, ...Object.values(r.values)]
          .join(" ")
          .toLowerCase()
          .includes(query.q.toLowerCase()),
    );
    matches.sort(
      (a, b) =>
        (a[query.sort].localeCompare(b[query.sort]) ||
          a.id.localeCompare(b.id)) * (query.order === "asc" ? 1 : -1),
    );
    const offset = (query.page - 1) * query.limit;
    ok(res, matches.slice(offset, offset + query.limit), {
      page: query.page,
      limit: query.limit,
      total: matches.length,
      statuses: [...new Set(rows.map((r) => r.status).filter(Boolean))],
    });
  };
}
export function resource(
  name: Resource,
  read: RequestHandler,
  create: RequestHandler[] = [],
) {
  const router = Router(),
    path = "/" + name;
  router.get(path, authorize(name), read);
  router.get(path + "/:id", authorize(name), read);
  router.post(
    path,
    authorize(name, true),
    ...(create.length ? create : [pending]),
  );
  router.all(
    [path, path + "/:id", path + "/:id/:action"],
    authorize(name, true),
    pending,
  );
  return router;
}
