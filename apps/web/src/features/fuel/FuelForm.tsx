import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Row } from "@agriflow/shared";
import { FormField } from "@/components/forms";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
import { api } from "@/lib/api";
import { OperationForm, Choices } from "@/features/farmers/OperationForm";
export function FuelForm({
  jobId: initialJob,
  equipmentId,
  onClose,
}: {
  jobId?: string;
  equipmentId?: string;
  onClose: () => void;
}) {
  const [key] = useState(() => crypto.randomUUID()),
    [jobId, setJob] = useState(initialJob ?? ""),
    [liters, setLiters] = useState(""),
    [price, setPrice] = useState("");
  const jobs = useQuery({
    queryKey: ["fuel-jobs"],
    enabled: !initialJob,
    queryFn: () => api<Row[]>("jobs?limit=100"),
  });
  const proof = useQuery({
    queryKey: ["fuel-equipment", jobId],
    enabled: Boolean(jobId && !equipmentId),
    queryFn: () => api<{ equipmentId: string }>("jobs/" + jobId + "/proof"),
  });
  if (!initialJob && jobs.isPending) return <LoadingSkeleton />;
  if (jobs.error)
    return <ErrorState error={jobs.error} retry={() => void jobs.refetch()} />;
  return (
    <OperationForm
      endpoint="fuel"
      label="Save diesel fill"
      onSaved={onClose}
      transform={(v) => ({
        ...v,
        idempotencyKey: key,
        equipmentId: equipmentId ?? proof.data?.data.equipmentId,
        filledAt: new Date(v.filledAt).toISOString(),
      })}
    >
      {initialJob ? (
        <input type="hidden" name="jobId" value={initialJob} />
      ) : (
        <Choices
          name="jobId"
          label="Assigned job"
          choices={(jobs.data?.data ?? [])
            .filter((j) =>
              ["ASSIGNED", "IN_PROGRESS", "PAUSED"].includes(j.status),
            )
            .map((j) => ({
              id: j.id,
              name: j.title + " · " + j.values.Machine,
            }))}
          value={jobId}
          onChange={setJob}
        />
      )}
      <FormField label="Fill date and time">
        <input type="datetime-local" name="filledAt" required />
      </FormField>
      <FormField label="Diesel quantity (litres)">
        <input
          name="liters"
          inputMode="decimal"
          required
          value={liters}
          onChange={(e) => setLiters(e.target.value)}
        />
      </FormField>
      <FormField label="Price per litre (₹)">
        <input
          name="pricePerLiter"
          inputMode="decimal"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </FormField>
      <p aria-live="polite">
        Estimated fill cost: ₹
        {Number.isFinite(Number(liters) * Number(price))
          ? (Number(liters) * Number(price)).toFixed(2)
          : "—"}
      </p>
      <p className="muted">The server calculates and stores the exact cost.</p>
      {proof.error && <p role="alert">{proof.error.message}</p>}
    </OperationForm>
  );
}
