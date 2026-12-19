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
  farmer?: { id: string; name: string; phone: string; villageId: string };
  onSaved?: () => void;
}) {
  const navigate = useNavigate();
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
        label="Village / district"
        choices={options.data.data.villages.map((v) => ({
          id: v.id,
          name: v.name + " · " + v.district.name,
        }))}
      />
      <p className="muted">
        Existing phone numbers are checked before registration. Saved fields can
        be reused for future requests.
      </p>
    </OperationForm>
  );
}
