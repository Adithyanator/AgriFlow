import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { api, records, defaults } from "@/lib/api";
export function RainForm({ onClose }: { onClose: () => void }) {
  const cache = useQueryClient();
  const villages = useQuery({
    queryKey: ["villages"],
    queryFn: () => records("villages", { ...defaults, limit: 100 }),
  });
  const save = useMutation({
    mutationFn: (body: FormData) =>
      api("weather", {
        villageId: body.get("villageId"),
        millimeters: body.get("mm"),
        measuredAt: new Date(body.get("time") + ":00+05:30").toISOString(),
      }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["records"] });
      toast.success("Rainfall recorded");
      onClose();
    },
  });
  if (villages.isPending) return <LoadingSkeleton />;
  if (villages.error) return <ErrorState error={villages.error} />;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(new FormData(e.currentTarget));
      }}
    >
      <FormField label="Village">
        <select required name="villageId">
          {villages.data.data.map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Measured at · IST">
        <input required type="datetime-local" name="time" />
      </FormField>
      <FormField label="Rainfall (mm)">
        <input
          required
          name="mm"
          type="number"
          min={0}
          max={5000}
          step="0.01"
        />
      </FormField>
      {save.error && <p role="alert">{save.error.message}</p>}
      <Button disabled={save.isPending}>Save rainfall</Button>
    </form>
  );
}
