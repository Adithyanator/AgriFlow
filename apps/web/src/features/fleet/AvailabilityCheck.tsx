import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms";
import { human } from "@/lib/utils";
import { checkAvailability } from "./api";
import type { Equipment } from "./types";

const explanation: Record<string, string> = {
  ALLOCATION_CONFLICT: "A booking overlaps this time.",
  MISSING_ALLOCATION: "An assignment has no recorded time. Check the schedule.",
  INCOMPATIBLE_ATTACHMENT: "The selected equipment is incompatible.",
};

export function AvailabilityCheck({ asset }: { asset: Equipment }) {
  const [error, setError] = useState("");
  const check = useMutation({ mutationFn: checkAvailability });
  const result = check.data?.data;
  return (
    <section className="panel p-5 stack">
      <div>
        <h2>Booking availability</h2>
        <p className="muted mt-1">
          Check equipment for a time window in IST. Scheduling confirms
          operators, travel time and reservations.
        </p>
      </div>
      <form
        className="flex flex-wrap gap-3 items-end"
        onChange={() => {
          check.reset();
          setError("");
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (check.isPending) return;
          const fields = new FormData(event.currentTarget);
          const start = String(fields.get("start")) + "+05:30";
          const end = String(fields.get("end")) + "+05:30";
          const attachmentId = String(fields.get("attachmentId") || "");
          if (!(Date.parse(start) < Date.parse(end))) {
            setError("Choose an end time after the start time.");
            return;
          }
          if (
            attachmentId &&
            !asset.compatible.some((a) => a.id === attachmentId)
          ) {
            setError("Choose a compatible attachment.");
            return;
          }
          setError("");
          check.mutate({
            equipmentId: asset.id,
            attachmentId: attachmentId || undefined,
            start: new Date(start).toISOString(),
            end: new Date(end).toISOString(),
          });
        }}
      >
        <FormField label="Start (IST)">
          <input name="start" type="datetime-local" required />
        </FormField>
        <FormField label="End (IST)">
          <input name="end" type="datetime-local" required />
        </FormField>
        {asset.compatible.length > 0 && (
          <FormField label="Attachment">
            <select name="attachmentId" className="sm:max-w-60">
              <option value="">Machine only</option>
              {asset.compatible.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <Button type="submit" variant="outline" disabled={check.isPending}>
          {check.isPending ? "Checking…" : "Check availability"}
        </Button>
      </form>
      {(error || check.error) && (
        <p role="alert" className="text-danger">
          {error || check.error?.message}
        </p>
      )}
      {result && (
        <p
          role="status"
          className={
            result.available ? "text-primary font-semibold" : "text-danger"
          }
        >
          {result.available
            ? "Equipment available for this window."
            : "Unavailable. " +
              result.reasons
                .map((r) => explanation[r] ?? human(r) + ".")
                .join(" ")}
        </p>
      )}
    </section>
  );
}
