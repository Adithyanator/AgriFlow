import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { FeatureOptions, PageSpec } from "@/config/pages";
import type { Row } from "@agriflow/shared";
import { Bell, CheckCircle2, Circle, Pencil, Plus, Trash2 } from "lucide-react";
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
    fieldId: string | null;
    serviceId: string | null;
    requestedField: { name: string } | null;
    requestedService: { name: string } | null;
    booking_enquiry: { id: string; status: string } | null;
  }[];
};

type TaskPackage = {
  id: string;
  label: string;
  hindi: string;
  match: RegExp;
  tools: string;
  defaultNote: string;
};

const taskPackages: TaskPackage[] = [
  {
    id: "land-prep",
    label: "Land Preparation",
    hindi: "जुताई और खेत तैयारी",
    match: /rotavator|tractor/i,
    tools: "Tractor + Rotavator",
    defaultNote: "Land preparation package (Tractor + Rotavator tilling)",
  },
  {
    id: "sowing",
    label: "Sowing Package",
    hindi: "बुवाई पैकेज",
    match: /seed drill|sowing/i,
    tools: "Seed Drill + Tractor",
    defaultNote: "Sowing package (Seed Drill setup)",
  },
  {
    id: "harvest",
    label: "Harvesting Package",
    hindi: "कटाई पैकेज",
    match: /harvester|reaper/i,
    tools: "Combine Harvester / Straw Reaper",
    defaultNote: "Harvesting package (Harvester + residue clearing)",
  },
  {
    id: "crop-care",
    label: "Spray & Field Tools",
    hindi: "छिड़काव व छोटे औज़ार",
    match: /small tools|sprayer|pump/i,
    tools: "Knapsack Sprayers / Water Pump",
    defaultNote: "Crop care package (Sprayer & field tools)",
  },
];

function FarmerRequestBox() {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fieldId, setFieldId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [requestedDate, setRequestedDate] = useState("");
  const [notes, setNotes] = useState("");
  const optionsQuery = useQuery({
    queryKey: ["farmer-booking-options"],
    queryFn: () => api<BookingOptions>("farmer-portal/booking-options"),
  });
  const resetForm = () => {
    setEditingId(null);
    setFieldId("");
    setServiceId("");
    setRequestedDate("");
    setNotes("");
    setOpen(false);
  };
  const submit = useMutation({
    mutationFn: () =>
      api<{ id: string; message?: string }>(
        editingId
          ? "farmer-portal/requests/" + editingId
          : "farmer-portal/requests",
        {
          fieldId,
          serviceId,
          ...(requestedDate ? { requestedDate } : {}),
          notes: notes.trim(),
        },
        editingId ? "PATCH" : "POST",
      ),
    onSuccess: async (res) => {
      toast.success(
        res.data.message ??
          (editingId ? "Booking request updated" : "Booking request submitted"),
      );
      resetForm();
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["farmer-booking-options"] }),
        cache.invalidateQueries({ queryKey: ["unread"] }),
      ]);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api("farmer-portal/requests/" + id, undefined, "DELETE"),
    onSuccess: async () => {
      toast.success("Booking request deleted");
      await cache.invalidateQueries({ queryKey: ["farmer-booking-options"] });
    },
    onError: (err) => toast.error(err.message),
  });
  const opt = optionsQuery.data?.data;
  return (
    <section className="panel p-4 sm:p-5 stack gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow text-accent">नई बुकिंग · Request Service</p>
          <h2 className="text-base mt-0.5">Need a machine for your field?</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/notifications">
              <Bell size={16} />
              Notifications
            </Link>
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (open) resetForm();
              else setOpen(true);
            }}
          >
            <Plus size={16} />
            {open ? "Close form" : "Request booking"}
          </Button>
        </div>
      </div>
      {open && (
        <form
          className="grid sm:grid-cols-2 gap-3 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!submit.isPending) submit.mutate();
          }}
        >
          <div className="sm:col-span-2 grid gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">
              Quick task packages · आसान कार्य पैकेज
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {taskPackages.map((pkg) => {
                const matched = opt?.services.find((s) =>
                  pkg.match.test(s.name),
                );
                const selected = matched && serviceId === matched.id;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    disabled={!matched}
                    onClick={() => {
                      if (!matched) return;
                      setServiceId(matched.id);
                      if (!notes.trim()) setNotes(pkg.defaultNote);
                    }}
                    className={cn(
                      "rounded-lg border p-2.5 text-left transition-colors disabled:opacity-50",
                      selected
                        ? "bg-tint border-primary text-primary"
                        : "bg-background hover:bg-tint/40 border-border",
                    )}
                  >
                    <strong className="block text-xs">{pkg.label}</strong>
                    <span className="block text-[11px] text-accent font-medium">
                      {pkg.hindi}
                    </span>
                    <span className="block text-[11px] text-secondary mt-1">
                      {pkg.tools}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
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
          <div className="sm:col-span-2 flex justify-end gap-2">
            {editingId && (
              <Button type="button" variant="outline" onClick={resetForm}>
                Cancel edit
              </Button>
            )}
            <Button disabled={submit.isPending}>
              {submit.isPending
                ? "Saving…"
                : editingId
                  ? "Save changes"
                  : "Submit booking request"}
            </Button>
          </div>
        </form>
      )}
      {!!opt?.requests.length && (
        <div className="border-t pt-3 grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
            My rental requests &amp; updates
          </p>
          {opt.requests.map((r) => {
            const canModify = r.status === "PENDING" && !r.booking_enquiry;
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background px-3 py-2.5 text-sm border"
              >
                <div className="min-w-0">
                  <strong>
                    {r.requestedService?.name ?? "Service request"}
                  </strong>
                  {r.requestedField ? " · " + r.requestedField.name : ""}
                  {r.requestedDate && (
                    <span className="text-xs text-secondary">
                      {" "}
                      · For{" "}
                      {new Date(r.requestedDate).toLocaleDateString("en-IN")}
                    </span>
                  )}
                  {r.notes && (
                    <span className="block text-xs text-secondary">
                      {r.notes}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusBadge
                    status={r.booking_enquiry ? r.booking_enquiry.status : r.status}
                  />
                  {canModify && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditingId(r.id);
                          setFieldId(r.fieldId ?? "");
                          setServiceId(r.serviceId ?? "");
                          setRequestedDate(
                            r.requestedDate ? r.requestedDate.slice(0, 10) : "",
                          );
                          setNotes(r.notes ?? "");
                          setOpen(true);
                        }}
                      >
                        <Pencil size={14} />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm("Delete this pending request?"))
                            remove.mutate(r.id);
                        }}
                      >
                        <Trash2 size={14} />
                        Delete
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function FarmerSummaryBox() {
  const { data } = useQuery({
    queryKey: ["farmer-summary"],
    queryFn: () =>
      api<{
        billed: string;
        collected: string;
        outstanding: string;
        overdue: string;
      }>("farmer-portal/summary"),
  });
  const totals = data?.data;
  if (!totals) return null;
  return (
    <section className="passbook-sheet p-4 sm:p-5 stack gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow text-accent">मेरा खाता · Khata Summary</p>
          <h2 className="text-base mt-0.5">Account &amp; Harvest Credit</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/farmer/rentals">Tools &amp; Rentals</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/farmer/invoices">My Bills</Link>
          </Button>
        </div>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ["Total billed", totals.billed],
          ["Paid", totals.collected],
          ["Outstanding", totals.outstanding],
          ["Overdue", totals.overdue],
        ].map(([label, val]) => (
          <div
            key={label}
            className="rounded-lg bg-white border border-border p-3"
          >
            <dt className="text-xs font-semibold uppercase tracking-wider text-secondary">
              {label}
            </dt>
            <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">
              ₹{val}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function BookingTracker({ page, rows }: { page: PageSpec; rows: Row[] }) {
  const { t } = useLanguage();
  if (page.path === "/farmer") return <FarmerSummaryBox />;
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
  detail: {
    "/farmer": "/finance/invoices/",
    "/farmer/invoices": "/finance/invoices/",
  },
};
