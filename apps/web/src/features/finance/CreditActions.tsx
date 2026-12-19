import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { FormField } from "@/components/forms";
import { Button } from "@/components/ui/button";

export function CreditActions({ invoiceId }: { invoiceId: string }) {
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: () =>
      api("invoices/" + invoiceId + "/credit", {
        dueAt: new Date(date + "T00:00:00+05:30").toISOString(),
        notes,
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["ledger"] }),
  });
  const reminder = useMutation({
    mutationFn: () =>
      api<{ repeated: boolean }>("invoices/" + invoiceId + "/remind", {}),
  });
  return (
    <div className="stack print:hidden">
      <details>
        <summary>Set harvest credit date</summary>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!mutation.isPending) mutation.mutate();
          }}
        >
          <FormField label="Harvest credit due date">
            <input
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </FormField>
          <FormField label="Credit agreement notes">
            <textarea
              required
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>
          <Button disabled={mutation.isPending}>Save credit date</Button>
          {mutation.error && <p role="alert">{mutation.error.message}</p>}
          {mutation.isSuccess && <p role="status">Credit date saved.</p>}
        </form>
      </details>
      <Button
        type="button"
        variant="outline"
        disabled={reminder.isPending}
        onClick={() => reminder.mutate()}
      >
        Send in-app reminder
      </Button>
      {reminder.error && <p role="alert">{reminder.error.message}</p>}
      {reminder.data && (
        <p role="status">
          {reminder.data.data.repeated
            ? "A reminder was already sent today."
            : "Reminder sent to the farmer's in-app account."}
        </p>
      )}
    </div>
  );
}
