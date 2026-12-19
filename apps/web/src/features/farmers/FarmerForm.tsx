import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FormField } from "@/components/forms";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
import { api } from "@/lib/api";
import { Choices, OperationForm, type Choice } from "./OperationForm";
export function FarmerForm({
  farmer,
  onSaved,
}: {
  farmer?: {
    id: string;
    name: string;
    phone: string;
    villageId: string;
    alternatePhone?: string | null;
    address?: string | null;
    language?: string | null;
    notes?: string | null;
    active?: boolean;
  };
  onSaved?: () => void;
}) {
  const navigate = useNavigate();
  const [villageId,setVillage] = useState(farmer?.villageId ?? "");
  const [params] = useSearchParams();
  const options = useQuery({
    queryKey: ["field-options"],
    queryFn: () =>
      api<{ villages: (Choice & { district: Choice })[] }>("fields/options"),
  });
  if (options.isPending) return <LoadingSkeleton />;
  if (options.error)
    return (
      <ErrorState error={options.error} retry={() => void options.refetch()} />
    );
  return (
    <OperationForm
      endpoint={farmer ? "farmers/" + farmer.id + "/update" : "farmers"}
      onSaved={(data) => {
        if (onSaved) onSaved();
        else navigate("/farmers/" + data.id);
      }}
      label={farmer ? "Update farmer" : "Register farmer"}
      transform={v => ({ ...v, alternatePhone: v.alternatePhone || undefined, active: v.active === 'true' })}
    >
      <FormField label="Full name">
        <input
          required
          name="name"
          minLength={2}
          maxLength={100}
          defaultValue={farmer?.name ?? params.get("name") ?? ""}
        />
      </FormField>
      <FormField label="Phone">
        <input
          required
          name="phone"
          type="tel"
          pattern="\+?[0-9]{10,15}"
          defaultValue={farmer?.phone ?? params.get("phone") ?? ""}
        />
      </FormField>
      <Choices
        name="villageId"
        value={villageId}
        onChange={setVillage}
        label="Village / district"
        choices={options.data.data.villages.map((v) => ({
          id: v.id,
          name: v.name + " · " + v.district.name,
        }))}
      />
      <FormField label="Alternate phone"><input name="alternatePhone" type="tel" defaultValue={farmer?.alternatePhone ?? ''}/></FormField>
      <FormField label="Address or landmark"><input name="address" maxLength={500} defaultValue={farmer?.address ?? ''}/></FormField>
      <FormField label="Preferred language"><select name="language" defaultValue={farmer?.language ?? 'hi'}><option value="hi">Hindi</option><option value="en">English</option></select></FormField>
      <FormField label="Notes"><textarea name="notes" maxLength={2000} defaultValue={farmer?.notes ?? ''}/></FormField>
      <FormField label="Farmer status"><select name="active" defaultValue={String(farmer?.active ?? true)}><option value="true">Active</option><option value="false">Archived — preserve history</option></select></FormField>
      <p className="muted">
        Existing phone numbers are checked before registration. Saved fields can
        be reused for future requests.
      </p>
    </OperationForm>
  );
}
