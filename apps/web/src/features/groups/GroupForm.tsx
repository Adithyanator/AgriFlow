import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { FormField } from "@/components/forms";
import {
  OperationForm,
  Choices,
  type Choice,
} from "@/features/farmers/OperationForm";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
export function GroupForm({ onClose }: { onClose: () => void }) {
  const result = useQuery({
    queryKey: ["field-options"],
    queryFn: () =>
      api<{ farmers: Choice[]; villages: Choice[] }>("fields/options"),
  });
  if (result.isPending) return <LoadingSkeleton />;
  if (result.error)
    return (
      <ErrorState error={result.error} retry={() => void result.refetch()} />
    );
  return (
    <OperationForm
      endpoint="groups"
      onSaved={onClose}
      label="Create farmer group"
      transform={(v, f) => ({
        ...v,
        memberIds: f.getAll("memberIds"),
        villageId: v.villageId || undefined,
        representativeId: v.representativeId || undefined,
        contactNumber: v.contactNumber || undefined,
      })}
    >
      <FormField label="Group name">
        <input name="name" required minLength={2} />
      </FormField>
      <Choices
        name="villageId"
        label="Village"
        choices={result.data.data.villages}
        optional
      />
      <FormField label="Member farmers">
        <select name="memberIds" multiple className="min-h-40">
          {result.data.data.farmers.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </FormField>
      <Choices
        name="representativeId"
        label="Representative (must be a member)"
        choices={result.data.data.farmers}
        optional
      />
      <FormField label="Contact number">
        <input name="contactNumber" type="tel" />
      </FormField>
      <FormField label="Notes">
        <textarea name="notes" maxLength={2000} />
      </FormField>
      <p className="muted">
        Group requests follow the same scheduling queue. Negotiated rates are
        versioned, and existing booking snapshots are preserved.
      </p>
    </OperationForm>
  );
}
