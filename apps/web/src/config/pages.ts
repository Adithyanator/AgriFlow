import { lazy, type ComponentType } from "react";
import type { Resource, Role, Row } from "@agriflow/shared";
export type PageSpec = {
  path: string;
  title: string;
  description: string;
  roles: Role[];
  columns: string[];
  resource: Resource;
  action?: string;
  form?: boolean;
};
export type FeatureOptions = {
  label: string;
  detail?: Record<string, string>;
  status?: Record<string, string>;
  Form?: ComponentType<{ onClose: () => void }>;
  Panel?: ComponentType<{ rows: Row[]; page: PageSpec }>;
};
type Feature = { routes: PageSpec[] };
const modules = import.meta.glob<Feature>("../features/*/routes.tsx", {
  eager: true,
});
const views = import.meta.glob<{ Page: ComponentType<{ page: PageSpec }> }>(
  "../features/*/pages.tsx",
);
export const pages = Object.entries(modules).flatMap(([path, { routes }]) => {
  const load = views[path.replace("/routes.tsx", "/pages.tsx")];
  const Page = lazy(async () => ({ default: (await load()).Page }));
  return routes.map((page) => ({
    ...page,
    form: [
      "/farmers/new",
      "/bookings/new",
      "/tools/checkout",
      "/tools/returns",
    ].includes(page.path),
    Page,
  }));
});
export function allowedPages(role: Role) {
  return pages.filter(
    (p) =>
      p.roles.includes(role) && !p.path.includes(":") && p.path !== "/login",
  );
}
