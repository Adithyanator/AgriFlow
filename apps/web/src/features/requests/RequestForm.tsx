import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { FormField, FileUpload } from "@/components/forms";
import { api } from "@/lib/api";
import { Choices, type Choice } from "@/features/farmers/OperationForm";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
export type IntakeOptions = {
  farmers: (Choice & { phone: string })[];
  fields: (Choice & { farmerId: string })[];
  services: Choice[];
  villages: Choice[];
  groups: Choice[];
  conversionAvailable: boolean;
};
export function RequestForm({ onClose }: { onClose: () => void }) {
  const cache = useQueryClient(),
    [params] = useSearchParams();
  const [farmerId, setFarmer] = useState(params.get("farmerId") ?? ""),
    [phone, setPhone] = useState("");
  const options = useQuery({
    queryKey: ["intake-options"],
    queryFn: () => api<IntakeOptions>("requests/options"),
  });
  const save = useMutation({
    mutationFn: (body: FormData) => api<{ message: string }>("requests", body),
    onSuccess: ({ data }) => {
      void cache.invalidateQueries();
      toast.success(data.message);
      onClose();
    },
  });
  if (options.isPending) return <LoadingSkeleton />;
  if (options.error)
    return (
      <ErrorState error={options.error} retry={() => void options.refetch()} />
    );
  const data = options.data.data,
    selected = data.farmers.find((f) => f.id === farmerId),
    matches =
      phone.length >= 4
        ? data.farmers.filter((f) => f.phone.includes(phone))
        : [];
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const body = new FormData(e.currentTarget);
        if (body.get("requestedDate"))
          body.set(
            "requestedDate",
            new Date(String(body.get("requestedDate"))).toISOString(),
          );
        save.mutate(body);
      }}
    >
      <p className="muted">
        Manual capture of calls, missed calls and uploaded voice notes.
      </p>
      <Choices
        name="farmerId"
        label="Existing farmer"
        choices={data.farmers}
        value={farmerId}
        onChange={setFarmer}
        optional
      />
      <FormField label="Contact name">
        <input
          key={"name" + farmerId}
          required
          name="contactName"
          minLength={2}
          maxLength={80}
          defaultValue={selected?.name}
        />
      </FormField>
      <FormField label="Phone">
        <input
          key={"phone" + farmerId}
          name="phone"
          type="tel"
          required
          pattern="\+?[0-9]{10,15}"
          defaultValue={selected?.phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </FormField>
      {matches.length > 0 && (
        <div className="panel p-3">
          <p>Possible existing farmers:</p>
          {matches.map((f) => (
            <Button
              key={f.id}
              type="button"
              variant="outline"
              onClick={() => setFarmer(f.id)}
            >
              {f.name} · {f.phone}
            </Button>
          ))}
        </div>
      )}
      <Choices
        name="villageId"
        label="Village"
        choices={data.villages}
        optional
      />
      <Choices
        name="serviceId"
        label="Requested service"
        choices={data.services}
        optional
      />
      <Choices
        key={"field" + farmerId}
        name="fieldId"
        label="Saved field"
        choices={data.fields.filter((f) => f.farmerId === farmerId)}
        optional
      />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Estimated original area">
          <input name="originalArea" inputMode="decimal" />
        </FormField>
        <FormField label="Original unit">
          <select name="originalUnit">
            <option value="">Not known</option>
            {["ACRE", "BIGHA", "HECTARE"].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField label="Preferred date and time">
        <input name="requestedDate" type="datetime-local" />
      </FormField>
      <FormField label="Source">
        <select name="source">
          <option value="CALL">Phone call</option>
          <option value="MISSED_CALL">Missed call</option>
          <option value="WHATSAPP_VOICE">WhatsApp voice note</option>
        </select>
      </FormField>
      <FormField label="Voice note · Ogg or WebM, 5 MiB max">
        <FileUpload name="audio" accept="audio/ogg,audio/webm" />
      </FormField>
      <FormField label="Callback required">
        <select name="callbackRequired">
          <option value="false">No</option>
          <option value="true">Yes</option>
        </select>
      </FormField>
      <FormField label="Notes">
        <textarea name="notes" maxLength={1000} />
      </FormField>
      {save.error && <p role="alert">{save.error.message}</p>}
      <Button disabled={save.isPending}>
        {save.isPending ? "Saving…" : "Save request"}
      </Button>
      <p className="muted">
        Save the enquiry first to preserve its details, then{" "}
        <Link className="text-primary" to="/farmers/new">
          register a new farmer
        </Link>{" "}
        if needed.
      </p>
    </form>
  );
}
