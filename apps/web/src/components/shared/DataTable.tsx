import type { Row } from "@agriflow/shared";
import { Link, useNavigate } from "react-router-dom";
import { display, cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { StatusBadge } from "./display";
import { Button } from "@/components/ui/button";
export function Facts({ row, columns }: { row: Row; columns: string[] }) {
  const { t } = useLanguage();
  return (
    <dl className="grid gap-3">
      {columns.map((c) => (
        <div key={c} className="flex gap-3 justify-between items-center">
          <dt className="text-secondary">{t(c)}</dt>
          <dd className="text-right break-words min-w-0">{cell(row, c)}</dd>
        </div>
      ))}
    </dl>
  );
}
function cell(row: Row, c: string) {
  const text = row.values[c] || "—";
  return c === "Status" && row.status ? (
    <StatusBadge status={row.status} />
  ) : (
    display(text)
  );
}
export function DataTable({
  rows,
  columns,
  detail,
  onSelect,
}: {
  rows: Row[];
  columns: string[];
  detail?: string;
  onSelect?: (row: Row) => void;
}) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const clickable = Boolean(detail || onSelect);
  function openRow(r: Row, target: EventTarget | null) {
    if (
      target instanceof HTMLElement &&
      target.closest("a, button, input, select, textarea")
    )
      return;
    if (detail) navigate(detail + r.id);
    else if (onSelect) onSelect(r);
  }
  function title(r: Row) {
    const name = cell(r, columns[0]);
    return detail ? (
      <Link
        className="text-primary hover:underline font-semibold"
        to={detail + r.id}
      >
        {name}
      </Link>
    ) : onSelect ? (
      <button
        className="text-left text-primary font-semibold hover:underline"
        onClick={() => onSelect(r)}
      >
        {name}
      </button>
    ) : (
      name
    );
  }
  return (
    <>
      <div className="hidden md:block panel overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{t(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={clickable ? (e) => openRow(r, e.target) : undefined}
                title={clickable ? "Click to view details" : undefined}
                className={cn(
                  "transition-colors",
                  clickable
                    ? "cursor-pointer hover:bg-tint/75 active:bg-tint"
                    : "hover:bg-muted/40",
                )}
              >
                {columns.map((c, i) => (
                  <td key={c} className="max-w-xs break-words">
                    {i ? cell(r, c) : title(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:hidden">
        {rows.map((r) => (
          <article
            key={r.id}
            onClick={clickable ? (e) => openRow(r, e.target) : undefined}
            className={cn(
              "panel p-4 border-l-4 border-l-primary transition-colors",
              clickable && "cursor-pointer hover:bg-tint/35 active:bg-tint/60",
            )}
          >
            <h2 className="mb-3 text-base">{title(r)}</h2>
            <Facts row={r} columns={columns.slice(1)} />
          </article>
        ))}
      </div>
    </>
  );
}
export function Pagination({
  page,
  limit,
  total,
  onChange,
}: {
  page: number;
  limit: number;
  total: number;
  onChange: (p: number) => void;
}) {
  return (
    <div className="flex items-center justify-between flex-wrap gap-2">
      <span className="muted">
        {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={page === 1}
          onClick={() => onChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          disabled={page * limit >= total}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
