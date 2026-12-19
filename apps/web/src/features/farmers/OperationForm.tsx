import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ReactNode } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
export function OperationForm({
  endpoint,
  children,
  onSaved,
  transform,
  label = "Save",
}: {
  endpoint: string;
  children: ReactNode;
  onSaved?: (data: { id: string }) => void;
  transform?: (values: Record<string, string>, form: FormData) => unknown;
  label?: string;
}) {
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: (body: unknown) => api<{ id: string }>(endpoint, body),
    onSuccess: (result) => {
      void cache.invalidateQueries();
      toast.success("Saved successfully");
      onSaved?.(result.data);
    },
  });
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const values = Object.fromEntries(
          [...data.entries()].filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        );
        save.mutate(transform ? transform(values, data) : values);
      }}
    >
      <fieldset disabled={save.isPending} className="stack">
        {children}
      </fieldset>
      {save.error && (
        <p role="alert" className="text-danger">
          {save.error.message}
        </p>
      )}
      <Button disabled={save.isPending}>
        {save.isPending ? "Saving…" : label}
      </Button>
    </form>
  );
}
export type Choice = { id: string; name: string };
export function Choices({
  name,
  label,
  choices,
  value,
  onChange,
  optional = false,
}: {
  name: string;
  label: string;
  choices: Choice[];
  value?: string;
  onChange?: (id: string) => void;
  optional?: boolean;
}) {
  return (
    <label className="grid gap-1.5">
      {label}
      <select
        name={name}
        required={!optional}
        value={value}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        defaultValue={value === undefined ? "" : undefined}
      >
        <option value="">Select {label.toLowerCase()}</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
