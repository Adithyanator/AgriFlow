import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { UseQueryResult } from "@tanstack/react-query";
import type { Row, Meta } from "@agriflow/shared";
import { ArrowRight, Plus } from "lucide-react";
import {
  type FeatureOptions,
  type PageSpec,
  allowedPages,
} from "@/config/pages";
import { useAccount } from "@/features/auth/hooks";
import { useFilters } from "@/hooks/useFilters";
import type { Filters } from "@/lib/api";
import { human } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { SearchInput, FilterBar, FormField } from "@/components/forms";
import { PermissionGuard } from "@/components/navigation/guards";
import { PageHeader } from "./display";
import { ErrorState, EmptyState, LoadingSkeleton } from "./states";
import { DataTable, Facts, Pagination } from "./DataTable";
import { FormDialog, DetailDrawer } from "./dialogs";
type Props<P extends PageSpec> = {
  page: P;
  options: FeatureOptions;
  useRecords: (
    page: P,
    filters: Filters,
    id?: string,
  ) => UseQueryResult<{ data: Row[]; meta: Meta }>;
};
export function ResourcePage<P extends PageSpec>({
  page,
  options,
  useRecords,
}: Props<P>) {
  const account = useAccount(),
    { id } = useParams();
  const { t } = useLanguage();
  const [open, set] = useState(false),
    [selected, select] = useState<Row>();
  const fixed = options.status?.[page.path];
  const { filters, update } = useFilters(fixed);
  const result = useRecords(page, filters, id);
  const { data: rows = [], meta = {} } = result.data ?? {};
  const [action, to] = page.action?.split(">") ?? [];
  const { Form, Panel } = options;
  const tabs = allowedPages(account.role).filter(
    (p) =>
      ["finance", "reports", "tools"].includes(page.path.split("/")[1]) &&
      p.path.split("/")[1] === page.path.split("/")[1],
  );
  const standalone = ["dashboard", "reports"].includes(page.resource);
  const columns = page.columns.filter(
    (c) => account.role === "OWNER" || !["Costs", "Revenue"].includes(c),
  );
  return (
    <div className="grid grid-cols-1 gap-5 min-w-0">
      <PageHeader page={page}>
        {to ? (
          <Button asChild>
            <Link to={to}>
              {t(action ?? "")}
              <ArrowRight />
            </Link>
          </Button>
        ) : (
          action &&
          !page.form && (
            <PermissionGuard resource={page.resource}>
              <Button disabled={!Form} onClick={() => set(true)}>
                {Form && <Plus />}
                {t(action)}
                {!Form && " · Planned"}
              </Button>
            </PermissionGuard>
          )
        )}
      </PageHeader>
      {tabs.length > 1 && (
        <nav
          aria-label={options.label}
          className="flex gap-1 flex-wrap border-b"
        >
          {tabs.map((t) => (
            <Link
              key={t.path}
              to={t.path}
              className={
                "px-3 py-2.5 font-medium " +
                (t.path === page.path
                  ? "border-b-2 border-primary text-primary"
                  : "text-secondary")
              }
            >
              {t.title}
            </Link>
          ))}
        </nav>
      )}
      {page.form ? (
        <div className="panel p-5 stack">
          <p className="muted">Form preview · Saving is not implemented.</p>
          <fieldset disabled className="grid sm:grid-cols-2 gap-4">
            {columns.map((c) => (
              <FormField key={c} label={c}>
                <input placeholder={c} />
              </FormField>
            ))}
          </fieldset>
          <Button disabled>{action} · Planned</Button>
        </div>
      ) : (
        <>
          {!standalone && !id && (
            <FilterBar>
              <SearchInput
                placeholder={t("Search records")}
                value={filters.q}
                onChange={(q) => update({ q })}
              />
              {!fixed && (
                <select
                  aria-label="Status"
                  value={filters.status}
                  onChange={(e) => update({ status: e.target.value })}
                >
                  <option value="">{t("All statuses")}</option>
                  {meta.statuses?.map((s) => (
                    <option key={s} value={s}>
                      {human(s)}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Sort"
                value={filters.sort}
                onChange={(e) =>
                  update({
                    sort: e.target.value as Filters["sort"],
                    order: e.target.value === "createdAt" ? "desc" : "asc",
                  })
                }
              >
                <option value="createdAt">{t("Newest first")}</option>
                <option value="title">{t("Name A–Z")}</option>
                <option value="status">{t("Status")}</option>
              </select>
            </FilterBar>
          )}
          {page.resource === "reports" && Panel ? (
            <Panel rows={[]} page={page} />
          ) : result.isPending ? (
            <LoadingSkeleton />
          ) : result.error ? (
            <ErrorState
              error={result.error}
              retry={() => void result.refetch()}
            />
          ) : !rows.length ? (
            <>
              {Panel &&
                ["/farmer", "/farmer/bookings"].includes(page.path) && (
                  <Panel page={page} rows={rows} />
                )}
              <EmptyState />
            </>
          ) : (
            <>
              {Panel && <Panel page={page} rows={rows} />}
              {!standalone &&
                (id ? (
                  <section className="panel p-5 max-w-2xl">
                    <Facts row={rows[0]} columns={columns} />
                  </section>
                ) : (
                  <>
                    <DataTable
                      columns={columns}
                      rows={rows}
                      detail={options.detail?.[page.path]}
                      onSelect={select}
                    />
                    <Pagination
                      page={filters.page}
                      limit={filters.limit}
                      total={meta.total ?? rows.length}
                      onChange={(page) => update({ page })}
                    />
                  </>
                ))}
            </>
          )}
        </>
      )}
      {open && Form && (
        <FormDialog title={action} onClose={() => set(false)}>
          <Form onClose={() => set(false)} />
        </FormDialog>
      )}
      {selected && (
        <DetailDrawer title={selected.title} onClose={() => select(undefined)}>
          <Facts
            row={selected}
            columns={Object.keys(selected.values).filter(
              (k) => selected.values[k] && selected.values[k] !== "—",
            )}
          />
          {page.resource === "requests" && (
            <div className="stack mt-5">
              <p lang="hi">
                नमस्ते {selected.title} जी, आपका अनुरोध दर्ज हुआ है। बुकिंग की पुष्टि अलग
                से की जाएगी।
              </p>
              <Button asChild>
                <Link to={"/bookings/new?enquiryId=" + selected.id}>
                  Open booking preview
                </Link>
              </Button>
            </div>
          )}
        </DetailDrawer>
      )}
    </div>
  );
}
