import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/shared/dialogs";
import { FormField } from "@/components/forms";
import { addEquipment, addType, editEquipment } from "./api";
import { useRefreshFleet } from "./hooks";
import { assetForm, typeForm, hoursLessThan } from "./validation";
import { Price } from "./components";
import type { Catalog, Equipment, EquipmentWrite } from "./types";

type Props = { catalog: Catalog; close: () => void };
function Actions({
  pending,
  close,
  error,
  label,
}: {
  pending: boolean;
  close: () => void;
  error?: string;
  label: string;
}) {
  return (
    <div className="pt-3 border-t">
      {error && (
        <p role="alert" className="text-danger mb-2">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={close}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : label}
        </Button>
      </div>
    </div>
  );
}

export function TypeForm({ catalog, close }: Props) {
  const cache = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(typeForm) });
  return (
    <FormDialog title="Add equipment type" onClose={close}>
      <form
        className="stack"
        noValidate
        onSubmit={handleSubmit(async (v) => {
          try {
            await addType({
              name: v.name,
              serviceId: v.serviceId || undefined,
            });
            await cache.invalidateQueries({ queryKey: ["fleet"] });
            toast.success("Equipment type added");
            close();
          } catch (e) {
            setError("root", {
              message: e instanceof Error ? e.message : "Could not save type.",
            });
          }
        })}
      >
        <FormField label="Type name" error={errors.name?.message}>
          <input {...register("name")} required maxLength={100} />
        </FormField>
        <FormField label="Rental service" error={errors.serviceId?.message}>
          <select {...register("serviceId")}>
            <option value="">No default service</option>
            {catalog.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </FormField>
        <Actions
          close={close}
          pending={isSubmitting}
          error={errors.root?.message}
          label="Save type"
        />
      </form>
    </FormDialog>
  );
}

export function EquipmentForm({
  asset,
  catalog,
  close,
  saved,
}: Props & { asset?: Equipment; saved: () => void }) {
  const refresh = useRefreshFleet();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(assetForm),
    defaultValues: {
      name: asset?.name ?? "",
      code: asset?.code ?? "",
      registration: asset?.registration ?? "",
      typeId: asset?.typeId ?? "",
      isAttachment: asset?.isAttachment ?? false,
      engineHours: asset?.engineHours ?? "0",
      intervalHours: asset?.configuredIntervalHours ?? "",
      lastServiceHours: asset?.configuredLastServiceHours ?? "",
      specifications: asset?.specifications ?? "",
      amount:
        asset?.rateSource === "EQUIPMENT" ? (asset.rate?.amount ?? "") : "",
      unit: asset?.rate?.unit ?? "HOUR",
      compatibleIds: asset?.compatible.map((a) => a.id) ?? [],
    },
  });
  const attachment = watch("isAttachment");
  const typeId = watch("typeId");
  const selected = catalog.types.find((t) => t.id === typeId);
  const checked = watch("compatibleIds");
  const candidates = catalog.assets.filter(
    (a) =>
      a.isAttachment !== attachment &&
      a.id !== asset?.id &&
      (a.status !== "RETIRED" || checked.includes(a.id)),
  );
  const submit = handleSubmit(async (v) => {
    if (asset?.engineHours && hoursLessThan(v.engineHours, asset.engineHours)) {
      setError("engineHours", { message: "The meter cannot decrease." });
      return;
    }
    const data: EquipmentWrite = {
      name: v.name,
      specifications: v.specifications,
      rate: v.amount ? { amount: v.amount, unit: v.unit } : null,
      engineHours: attachment ? null : v.engineHours,
      intervalHours: attachment ? null : v.intervalHours || null,
      lastServiceHours: attachment ? null : v.lastServiceHours || null,
      compatibleIds: v.compatibleIds,
    };
    try {
      if (asset)
        await editEquipment(asset.id, { ...data, updatedAt: asset.updatedAt });
      else
        await addEquipment({
          ...data,
          code: v.code,
          registration: v.registration,
          isAttachment: v.isAttachment,
          typeId: v.typeId,
        });
      await refresh();
      toast.success(asset ? "Equipment updated" : "Equipment registered");
      saved();
    } catch (e) {
      setError("root", {
        message: e instanceof Error ? e.message : "Unable to save equipment.",
      });
    }
  });
  return (
    <FormDialog
      title={asset ? "Edit equipment" : "Add Equipment"}
      onClose={close}
    >
      <form onSubmit={submit} className="stack" noValidate>
        <div className="grid sm:grid-cols-2 gap-3">
          <FormField label="Equipment code" error={errors.code?.message}>
            <input
              {...register("code")}
              readOnly={!!asset}
              placeholder="TR-009"
              maxLength={32}
              required
            />
          </FormField>
          <FormField label="Registration" error={errors.registration?.message}>
            <input
              {...register("registration")}
              readOnly={!!asset}
              placeholder="Defaults to code"
              maxLength={40}
            />
          </FormField>
        </div>
        <FormField label="Equipment name" error={errors.name?.message}>
          <input {...register("name")} maxLength={100} required />
        </FormField>
        <FormField label="Equipment type" error={errors.typeId?.message}>
          <select {...register("typeId")} disabled={!!asset} required>
            <option value="">Select a type</option>
            {catalog.types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </FormField>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            disabled={!!asset}
            {...register("isAttachment", {
              onChange: () => {
                setValue("compatibleIds", []);
                setValue("engineHours", "0");
                setValue("intervalHours", "");
                setValue("lastServiceHours", "");
              },
            })}
          />
          Non-powered attachment
        </label>
        <FormField
          label="Specifications"
          error={errors.specifications?.message}
        >
          <textarea
            rows={2}
            {...register("specifications")}
            maxLength={1000}
            placeholder="Manufacturer, model, capacity and other details"
          />
        </FormField>
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-2 text-sm font-semibold">Rental pricing</legend>
          <FormField label="Rate (₹)" error={errors.amount?.message}>
            <input
              inputMode="decimal"
              {...register("amount")}
              placeholder="Service default"
            />
          </FormField>
          <FormField label="Billing unit">
            <select {...register("unit")}>
              <option value="HOUR">Per hour</option>
              <option value="ACRE">Per acre</option>
            </select>
          </FormField>
        </fieldset>
        <p className="text-xs text-secondary -mt-2">
          Leave rate blank to use the service default{" "}
          {selected?.rate ? (
            <Price rate={selected.rate} />
          ) : (
            "(none configured)"
          )}
          .
        </p>
        {!attachment && (
          <fieldset className="grid sm:grid-cols-3 gap-3">
            <legend className="font-semibold mb-2">
              Engine & service · hours
            </legend>
            <FormField
              label="Current meter"
              error={errors.engineHours?.message}
            >
              <input
                inputMode="decimal"
                {...register("engineHours")}
                required
              />
            </FormField>
            <FormField
              label="Service interval"
              error={errors.intervalHours?.message}
            >
              <input
                inputMode="decimal"
                {...register("intervalHours")}
                placeholder={asset?.maintenance.intervalHours ?? "Default"}
              />
            </FormField>
            <FormField
              label="Last service"
              error={errors.lastServiceHours?.message}
            >
              <input
                inputMode="decimal"
                {...register("lastServiceHours")}
                placeholder={asset?.maintenance.lastServiceHours ?? "Unknown"}
              />
            </FormField>
          </fieldset>
        )}
        <fieldset className="border p-3 rounded-lg">
          <legend className="font-semibold px-1">
            Compatible {attachment ? "machines" : "attachments"}
          </legend>
          <div className="grid gap-2 max-h-36 overflow-y-auto">
            {candidates.length ? (
              candidates.map((a) => (
                <label key={a.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked.includes(a.id)}
                    onChange={(e) =>
                      setValue(
                        "compatibleIds",
                        e.target.checked
                          ? [...checked, a.id]
                          : checked.filter((id) => id !== a.id),
                      )
                    }
                  />
                  {a.code} · {a.name}
                </label>
              ))
            ) : (
              <p className="muted">No matching equipment registered.</p>
            )}
          </div>
        </fieldset>
        <Actions
          close={close}
          pending={isSubmitting}
          error={errors.root?.message ?? errors.compatibleIds?.message}
          label={asset ? "Save changes" : "Register equipment"}
        />
      </form>
    </FormDialog>
  );
}
