import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { PageHeader } from "@/components/shared/display";
import { FormField } from "@/components/forms";
import { FormDialog } from "@/components/shared/dialogs";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { FeaturePage } from "./types";

type SettingItem = {
  id: string;
  key: string;
  value: unknown;
  description: string;
  updatedAt: string;
};

export function Page({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const [editing, setEditing] = useState<SettingItem | null>(null);
  const [rawValue, setRawValue] = useState("");
  const [reason, setReason] = useState("");

  const settings = useQuery({
    queryKey: ["settings-all"],
    queryFn: async () => (await api<SettingItem[]>("settings/all")).data,
  });

  const save = useMutation({
    mutationFn: () => {
      let parsed: unknown = rawValue;
      try {
        parsed = JSON.parse(rawValue);
      } catch {
        parsed = rawValue;
      }
      return api("settings", {
        key: editing!.key,
        value: parsed,
        description: editing!.description,
        reason: reason.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Setting updated and audited");
      setEditing(null);
      setReason("");
      void cache.invalidateQueries({ queryKey: ["settings-all"] });
      void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
    },
  });

  if (settings.isPending) return <LoadingSkeleton />;
  if (settings.error)
    return (
      <ErrorState
        error={settings.error}
        retry={() => void settings.refetch()}
      />
    );

  return (
    <div className="grid gap-5">
      <PageHeader page={page} />
      <div className="panel overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th>Key</th>
              <th>Value</th>
              <th>Description</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {settings.data.map((s) => (
              <tr key={s.id}>
                <td className="font-mono text-xs font-semibold">{s.key}</td>
                <td className="font-mono text-xs">
                  {JSON.stringify(s.value)}
                </td>
                <td className="text-secondary">{s.description}</td>
                <td>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setEditing(s);
                      setRawValue(JSON.stringify(s.value));
                    }}
                  >
                    Edit
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <FormDialog
          title={`Edit ${editing.key}`}
          onClose={() => setEditing(null)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <p className="muted">{editing.description}</p>
            <FormField label="JSON value">
              <textarea
                required
                rows={3}
                className="font-mono text-xs"
                value={rawValue}
                onChange={(e) => setRawValue(e.target.value)}
              />
            </FormField>
            <FormField label="Reason (optional)">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
            {save.error && (
              <p role="alert" className="text-danger">
                {save.error.message}
              </p>
            )}
            <Button disabled={save.isPending}>
              <Save size={15} /> Save setting
            </Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}
