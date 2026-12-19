import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { FeatureOptions, PageSpec } from "@/config/pages";
import type { Row } from "@agriflow/shared";
import { CheckCircle2, Circle, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms";
import { StatusBadge } from "@/components/shared/display";

const steps = [
  "REQUESTED",
  "QUEUED",
  "ASSIGNED",
  "IN_PROGRESS",
  "COMPLETED",
] as const;

const stepLabels: Record<string, string> = {
  REQUESTED: "Requested",
  QUEUED: "Queued",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Field",
  COMPLETED: "Completed",
};

type BookingOptions = {
  fields: { id: string; name: string; village: { name: string } }[];
  services: { id: string; name: string; unit: string }[];
  requests: {
    id: string;
    status: string;
    receivedAt: string;
    requestedDate: string | null;
    notes: string | null;
    requestedField: { name: string } | null;
    requestedService: { name: string } | null;
  }[];
};

function FarmerRequestBox() {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [fieldId, setFieldId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const [notes, setNotes] = useState("");
  const optionsQuery = useQuery({
    queryKey: ["farmer-booking-options"],
    queryFn: () => api<BookingOptions>("farmer-portal/booking-options"),
  });
  const submit = useMutation({
    mutationFn: () =>
      api<{ id: string; message: string }>("farmer-portal/requests", {
        fieldId,
        serviceId,
        ...(requestedDate ? { requestedDate } : {}),
        notes: notes.trim(),
      }),
    onSuccess: async (res) => {
      toast.success(res.data.message);
      setFieldId("");
      setServiceId("");
      setRequestedDate("");
      setNotes("");
      setOpen(false);
      await cache.invalidateQueries({ queryKey: ["farmer-booking-options"] });
    },
  });
  const opt = optionsQuery.data?.data;
  return (
    <section className="panel p-4 sm:p-5 stack gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow text-accent">नई बुकिंग · Request Service</p>
          <h2 className="text-base mt-0.5">Need a machine for your field?</h2>
        </div>
        <Button type="button" onClick={() => setOpen((v) => !v)}>
          <Plus size={16} />
          {open ? "Close form" : "Request booking"}
        </Button>
      </div>
      {open && (
        <form
          className="grid sm:grid-cols-2 gap-3 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!submit.isPending) submit.mutate();
          }}
        >
          <FormField label="Your field">
            <select
              required
              value={fieldId}
              onChange={(e) => setFieldId(e.target.value)}
            >
              <option value="">Select field</option>
              {opt?.fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {f.village.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Service needed">
            <select
              required
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
            >
              <option value="">Select service</option>
              {opt?.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.unit.toLowerCase()})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Preferred date">
            <input
              type="date"
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
            />
          </FormField>
          <FormField label="Work details">
            <input
              required
              minLength={3}
              maxLength={500}
              placeholder="e.g. Rotavator tilling needed"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>
          {submit.error && (
            <p role="alert" className="text-danger sm:col-span-2">
              {submit.error.message}
            </p>
          )}
          <div className="sm:col-span-2 flex justify-end">
            <Button disabled={submit.isPending}>
              {submit.isPending ? "Sending…" : "Submit booking request"}
            </Button>
          </div>
        </form>
      )}
      {!!opt?.requests.length && (
        <div className="border-t pt-3 grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
            Submitted requests
          </p>
          {opt.requests.slice(0, 3).map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background px-3 py-2 text-sm border"
            >
              <div>
                <strong>
                  {r.requestedService?.name ?? "Service request"}
                </strong>
                {r.requestedField ? " · " + r.requestedField.name : ""}
                {r.notes && (
                  <span className="block text-xs text-secondary">
                    {r.notes}
                  </span>
                )}
              </div>
              <StatusBadge status={r.status} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function BookingTracker({ page, rows }: { page: PageSpec; rows: Row[] }) {
  const { t } = useLanguage();
  if (page.path !== "/farmer/bookings") return null;
  const active =
    rows.find((r) => !["COMPLETED", "CANCELLED"].includes(r.status)) ?? rows[0];
  const idx = active
    ? steps.indexOf(
        active.status === "SCHEDULED"
          ? "ASSIGNED"
          : (active.status as (typeof steps)[number]),
      )
    : -1;
  return (
    <div className="stack gap-4">
      <FarmerRequestBox />
      {active && (
        <section className="passbook-sheet p-4 sm:p-5 stack gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow text-accent">{t("Booking progress")}</p>
              <h2 className="text-base mt-0.5">
                {active.title} · {active.values.Service}
              </h2>
            </div>
            <span className="text-xs font-semibold text-primary">
              {active.status}
            </span>
          </div>
          <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {steps.map((s, i) => {
              const done = idx >= i;
              return (
                <li
                  key={s}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold",
                    done
                      ? "bg-tint border-primary/30 text-primary"
                      : "bg-white border-border text-secondary",
                  )}
                >
                  {done ? (
                    <CheckCircle2 size={15} className="shrink-0" />
                  ) : (
                    <Circle size={15} className="shrink-0 opacity-50" />
                  )}
                  <span>{stepLabels[s]}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

export const options: FeatureOptions = {
  label: "Farmer Dashboard",
  Panel: BookingTracker,
};
