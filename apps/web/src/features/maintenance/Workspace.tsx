import { useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/features/auth/hooks";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
type Option = { id: string; name: string };
type Field = [
  name: string,
  label: string,
  kind?: Option[] | "date" | "datetime-local" | "money" | "int" | "text",
  initial?: string,
  optional?: boolean,
];
export function Action({
  title,
  path,
  fields = [],
  values = {},
}: {
  title: string;
  path: string;
  fields?: Field[];
  values?: Record<string, string>;
}) {
  const cache = useQueryClient();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const mutation = useMutation({
    mutationFn: (body: object) => api(path, body),
    onSuccess: async () => {
      setKey(crypto.randomUUID());
      toast.success(title + " saved");
      await cache.invalidateQueries();
    },
  });
  return (
    <details className="panel p-4 print:hidden">
      <summary className="font-semibold text-primary cursor-pointer">
        {title}
      </summary>
      <form
        key={key}
        className="stack gap-3 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const payload: Record<string, string> = { ...values };
          for (const [name, , kind] of fields) {
            const v = String(data.get(name) ?? "").trim();
            if (v)
              payload[name] = kind === "datetime-local" ? v + ":00+05:30" : v;
          }
          if (window.confirm(title + "?")) mutation.mutate({ ...payload, key });
        }}
      >
        {fields.map(([name, label, kind = "text", initial, optional]) => (
          <FormField key={name} label={label}>
            {Array.isArray(kind) ? (
              <select
                name={name}
                required={!optional}
                defaultValue={initial ?? ""}
              >
                <option value="">Select</option>
                {kind.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                name={name}
                required={!optional}
                defaultValue={initial}
                type={kind === "money" || kind === "int" ? "number" : kind}
                min={kind === "money" ? "0" : kind === "int" ? "1" : undefined}
                step={kind === "money" ? "0.01" : undefined}
                maxLength={400}
              />
            )}
          </FormField>
        ))}
        {mutation.error && (
          <p role="alert" className="text-danger">
            {mutation.error.message}
          </p>
        )}
        <Button disabled={mutation.isPending}>{title}</Button>
      </form>
    </details>
  );
}
export function Workspace<T>({
  path,
  children,
}: {
  path: string;
  children: (data: T) => ReactNode;
}) {
  const account = useAccount();
  const query = useQuery({
    queryKey: ["operations", account.id, path],
    queryFn: () => api<T>(path),
  });
  return query.error ? (
    <ErrorState error={query.error} retry={() => void query.refetch()} />
  ) : query.data ? (
    <div className="stack gap-4 [overflow-wrap:anywhere]">
      {children(query.data.data)}
    </div>
  ) : (
    <LoadingSkeleton />
  );
}
