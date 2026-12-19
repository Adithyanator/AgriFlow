import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormField, FileUpload } from "@/components/forms";
import { api } from "@/lib/api";
export function RequestForm({ onClose }: { onClose: () => void }) {
  const cache = useQueryClient();
  const save = useMutation({
    mutationFn: (body: FormData) => api<{ message: string }>("requests", body),
    onSuccess: ({ data }) => {
      void cache.invalidateQueries({ queryKey: ["records"] });
      toast.success(data.message);
      onClose();
    },
  });
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(new FormData(e.currentTarget));
      }}
    >
      <FormField label="Contact name">
        <input required name="contactName" minLength={2} maxLength={80} />
      </FormField>
      <FormField label="Phone">
        <input name="phone" type="tel" required pattern="[0-9]{10,15}" />
      </FormField>
      <FormField label="Source">
        <select name="source">
          <option value="CALL">Call</option>
          <option value="MISSED_CALL">Missed call</option>
          <option value="WHATSAPP_VOICE">WhatsApp voice</option>
        </select>
      </FormField>
      <FormField label="Voice note · Ogg or WebM, 5 MB max">
        <FileUpload name="audio" accept="audio/ogg,audio/webm" />
      </FormField>
      <FormField label="Notes">
        <textarea name="notes" maxLength={1000} />
      </FormField>
      {save.error && <p role="alert">{save.error.message}</p>}
      <Button disabled={save.isPending}>Save request</Button>
    </form>
  );
}
