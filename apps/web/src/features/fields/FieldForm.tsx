import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FormField } from "@/components/forms";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
import { api } from "@/lib/api";
import {
  Choices,
  OperationForm,
  type Choice,
} from "@/features/farmers/OperationForm";
export function FieldForm({ onClose }: { onClose: () => void }) {
  const [params] = useSearchParams();
  const [farmerId, setFarmer] = useState(params.get("farmerId") ?? ""),
    [villageId, setVillage] = useState(""),
    [area, setArea] = useState(""),
    [unit, setUnit] = useState("ACRE");
  const options = useQuery({
    queryKey: ["field-options"],
    queryFn: () =>
      api<{
        farmers: Choice[];
        villages: Choice[];
        crops: Choice[];
        seasons: Choice[];
      }>("fields/options"),
  });
  const conversion = useQuery({
    queryKey: ["land-preview", villageId, area, unit],
    enabled: Boolean(
      villageId && /^\d+(\.\d{1,4})?$/.test(area) && Number(area) > 0,
    ),
    retry: false,
    queryFn: () =>
      api<{ acresPerUnit: string; areaInAcres: string; illustrative: boolean }>(
        "fields/convert",
        { villageId, area, unit },
      ),
  });
  if (options.isPending) return <LoadingSkeleton />;
  if (options.error)
    return (
      <ErrorState error={options.error} retry={() => void options.refetch()} />
    );
  const data = options.data.data;
  return (
    <OperationForm endpoint="fields" onSaved={onClose} label="Save field">
      <Choices
        name="farmerId"
        label="Farmer"
        choices={data.farmers}
        value={farmerId}
        onChange={setFarmer}
      />
      <FormField label="Field name">
        <input name="name" required minLength={2} maxLength={100} />
      </FormField>
      <Choices
        name="villageId"
        label="Village"
        choices={data.villages}
        value={villageId}
        onChange={setVillage}
      />
      <div className="grid sm:grid-cols-2 gap-3">
        <FormField label="Original area">
          <input
            name="area"
            required
            inputMode="decimal"
            pattern="[0-9]+(\.[0-9]{1,4})?"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </FormField>
        <FormField label="Land unit">
          <select
            name="unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          >
            {["ACRE", "BIGHA", "HECTARE"].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </FormField>
      </div>
      <div aria-live="polite" className="rounded-lg bg-tint p-3">
        {conversion.error ? (
          <p role="alert">{conversion.error.message}</p>
        ) : conversion.data ? (
          <>
            <strong>{conversion.data.data.areaInAcres} acres</strong>
            <p>
              Configured factor: {conversion.data.data.acresPerUnit} acre per{" "}
              {unit.toLowerCase()}
            </p>
            {conversion.data.data.illustrative && (
              <p>
                Illustrative demo conversion, not an official district value.
              </p>
            )}
          </>
        ) : (
          "Enter village and area to preview conversion."
        )}
      </div>
      <Choices name="cropId" label="Crop" choices={data.crops} />
      <Choices name="seasonId" label="Season" choices={data.seasons} />
    </OperationForm>
  );
}
