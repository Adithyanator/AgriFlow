import type { ResponseBody, Row, Resource } from "@agriflow/shared";
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function api<T>(
  path: string,
  body?: unknown,
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
) {
  const form = body instanceof FormData;
  const httpMethod = method ?? (body === undefined ? "GET" : "POST");
  const response = await fetch("/api/v1/" + path, {
    credentials: "same-origin",
    method: httpMethod,
    headers: form ? {} : { "Content-Type": "application/json" },
    body:
      body === undefined
        ? undefined
        : form
          ? body
          : JSON.stringify(body),
  });
  const result: ResponseBody<T> = await response.json();
  if (!result.success) {
    if (response.status === 401 && !path.startsWith("auth/"))
      window.dispatchEvent(new Event("session-expired"));
    throw new ApiError(response.status, result.error.message);
  }
  return result;
}
export type Filters = {
  page: number;
  q: string;
  status: string;
  sort: "title" | "createdAt" | "status";
  order: "asc" | "desc";
  limit: number;
};
export const defaults: Filters = {
  page: 1,
  q: "",
  status: "",
  sort: "createdAt",
  order: "desc",
  limit: 20,
};
export async function records(
  resource: Resource,
  filters: Filters,
  id?: string,
) {
  if (id) {
    const { data, meta } = await api<Row>(
      resource + "/" + encodeURIComponent(id),
    );
    return { data: [data], meta };
  }
  const params = new URLSearchParams(
    Object.entries(filters).map(([k, v]) => [k, String(v)]),
  );
  return api<Row[]>(resource + "?" + params);
}
