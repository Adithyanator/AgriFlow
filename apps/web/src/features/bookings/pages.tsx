import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CalendarPlus,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  MessageSquarePlus,
  ArrowLeft,
  Users,
} from "lucide-react";
import { ResourcePage } from "@/components/shared/ResourcePage";
import { PageHeader, StatusBadge, StatCard } from "@/components/shared/display";
import { FormField } from "@/components/forms";
import { FormDialog } from "@/components/shared/dialogs";
import {
  ErrorState,
  EmptyState,
  LoadingSkeleton,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { display } from "@/lib/utils";
import type { FeaturePage } from "./types";
import { useRecords } from "./hooks";
import { options } from "./components";
import {
  fetchBookingDetail,
  fetchBookingOptions,
  fetchQueueDashboard,
  type QueueDashboardData,
} from "./api";

function CreateBookingPage({ page }: { page: FeaturePage }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [params] = useSearchParams();
  const enquiryId = params.get("enquiryId") ?? "";

  const meta = useQuery({
    queryKey: ["booking-options"],
    queryFn: fetchBookingOptions,
  });

  const [mode, setMode] = useState<"single" | "group">("single");
  const [farmerId, setFarmerId] = useState("");
  const [fieldId, setFieldId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [requestedDate, setRequestedDate] = useState("2026-07-12T09:00");
  const [estimatedArea, setEstimatedArea] = useState("3");
  const [estimatedDuration, setEstimatedDuration] = useState("3");
  const [urgency, setUrgency] = useState("3");
  const [preferredWindow, setPreferredWindow] = useState("MORNING");
  const [attachmentRequired, setAttachmentRequired] = useState(false);
  const [reason, setReason] = useState("");
  const [selectedEnquiry, setSelectedEnquiry] = useState(enquiryId);
  const [groupFieldIds, setGroupFieldIds] = useState<string[]>([]);
  const prefilledEnquiryRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enquiryId || !meta.data || prefilledEnquiryRef.current === enquiryId) {
      return;
    }
    const enq = meta.data.enquiries.find((x) => x.id === enquiryId);
    if (!enq) return;
    prefilledEnquiryRef.current = enquiryId;
    setSelectedEnquiry(enq.id);
    if (enq.farmerId) {
      setFarmerId(enq.farmerId);
      const f = meta.data.farmers.find((x) => x.id === enq.farmerId);
      if (f?.fields[0]?.id) setFieldId(f.fields[0].id);
    }
    if (enq.notes) setReason(enq.notes);
  }, [enquiryId, meta.data]);

  const saveSingle = useMutation({
    mutationFn: () =>
      api<{ bookingId: string }>("bookings", {
        farmerId,
        fieldId,
        groupId: groupId || undefined,
        serviceId,
        enquiryId: selectedEnquiry || undefined,
        requestedDate: new Date(requestedDate + ":00+05:30").toISOString(),
        estimatedArea,
        estimatedDuration,
        urgency: Number(urgency),
        preferredWindow,
        attachmentRequired,
        reason: reason.trim() || undefined,
        autoQueue: true,
      }),
    onSuccess: (res) => {
      void cache.invalidateQueries({ queryKey: ["records"] });
      void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
      toast.success("Booking created and added to AgriQueue");
      navigate(`/bookings/${res.data.bookingId}`);
    },
  });

  const saveGroup = useMutation({
    mutationFn: () => {
      const data = meta.data!;
      const items = data.farmers
        .filter((f) => f.groupIds.includes(groupId))
        .flatMap((f) =>
          f.fields
            .filter((fld) => groupFieldIds.includes(fld.id))
            .map((fld) => ({
              farmerId: f.id,
              fieldId: fld.id,
              estimatedArea,
              estimatedDuration,
            })),
        );
      return api<{ batchId: string; bookingIds: string[] }>("bookings/group", {
        groupId,
        serviceId,
        requestedDate: new Date(requestedDate + ":00+05:30").toISOString(),
        urgency: Number(urgency),
        preferredWindow,
        reason: reason.trim() || undefined,
        items,
      });
    },
    onSuccess: (res) => {
      void cache.invalidateQueries({ queryKey: ["records"] });
      void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
      toast.success(`Created ${res.data.bookingIds.length} group bookings`);
      navigate("/bookings");
    },
  });

  if (meta.isPending) return <LoadingSkeleton />;
  if (meta.error)
    return <ErrorState error={meta.error} retry={() => void meta.refetch()} />;

  const selectedFarmer = meta.data.farmers.find((f) => f.id === farmerId);
  const selectedService = meta.data.services.find((s) => s.id === serviceId);
  const selectedGroup = meta.data.groups.find((g) => g.id === groupId);
  const effectiveGroupRate = selectedGroup?.rates.find(
    (r) => r.serviceId === serviceId,
  );
  const displayedRate = effectiveGroupRate?.rate ?? selectedService?.rate;

  const groupMembers = selectedGroup
    ? meta.data.farmers.filter((f) => f.groupIds.includes(selectedGroup.id))
    : [];

  return (
    <div className="grid gap-5 max-w-4xl">
      <PageHeader page={page}>
        <Button variant="outline" asChild>
          <Link to="/bookings">
            <ArrowLeft size={16} /> Back to bookings
          </Link>
        </Button>
      </PageHeader>

      <div className="flex gap-2">
        <Button
          type="button"
          variant={mode === "single" ? "default" : "outline"}
          onClick={() => setMode("single")}
        >
          <CalendarPlus size={16} /> Single / Phone-assisted
        </Button>
        <Button
          type="button"
          variant={mode === "group" ? "default" : "outline"}
          onClick={() => setMode("group")}
        >
          <Users size={16} /> Group Booking
        </Button>
      </div>

      <form
        className="panel p-6 grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === "single") saveSingle.mutate();
          else saveGroup.mutate();
        }}
      >
        {mode === "single" ? (
          <>
            {meta.data.enquiries.length > 0 && (
              <FormField label="Link pending phone / voice enquiry (optional)">
                <select
                  value={selectedEnquiry}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedEnquiry(id);
                    const enq = meta.data.enquiries.find((x) => x.id === id);
                    if (enq?.farmerId) {
                      setFarmerId(enq.farmerId);
                      const f = meta.data.farmers.find(
                        (x) => x.id === enq.farmerId,
                      );
                      setFieldId(f?.fields[0]?.id ?? "");
                    }
                    if (enq?.notes && !reason) setReason(enq.notes);
                  }}
                >
                  <option value="">None (direct booking)</option>
                  {meta.data.enquiries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.contactName} · {e.source} ({e.phone})
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField label="Farmer">
                <select
                  required
                  value={farmerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setFarmerId(id);
                    const f = meta.data.farmers.find((x) => x.id === id);
                    setFieldId(f?.fields[0]?.id ?? "");
                    setGroupId("");
                  }}
                >
                  <option value="">Select farmer…</option>
                  {meta.data.farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} · {f.village} ({f.phone})
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Field & Crop">
                <select
                  required
                  value={fieldId}
                  onChange={(e) => setFieldId(e.target.value)}
                  disabled={!selectedFarmer}
                >
                  <option value="">Select field…</option>
                  {selectedFarmer?.fields.map((fld) => (
                    <option key={fld.id} value={fld.id}>
                      {fld.name} · {fld.crop} ({fld.area} {fld.unit})
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Farmer Group (optional for group rate)">
                <select
                  value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}
                  disabled={!selectedFarmer}
                >
                  <option value="">Standard individual rate</option>
                  {meta.data.groups
                    .filter((g) => selectedFarmer?.groupIds.includes(g.id))
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                </select>
              </FormField>
              <FormField label="Equipment / Service">
                <select
                  required
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                >
                  <option value="">Select service…</option>
                  {meta.data.services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (₹{s.rate ?? "—"}/{s.unit})
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          </>
        ) : (
          <div className="grid gap-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField label="Farmer Group">
                <select
                  required
                  value={groupId}
                  onChange={(e) => {
                    setGroupId(e.target.value);
                    setGroupFieldIds([]);
                  }}
                >
                  <option value="">Select group…</option>
                  {meta.data.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.memberIds.length} members)
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Service">
                <select
                  required
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                >
                  <option value="">Select service…</option>
                  {meta.data.services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            {groupMembers.length > 0 && (
              <div className="border rounded-lg p-3 grid gap-2 max-h-56 overflow-y-auto">
                <p className="text-xs font-semibold text-secondary uppercase">
                  Select group member fields ({groupFieldIds.length} selected)
                </p>
                {groupMembers.map((m) =>
                  m.fields.map((fld) => (
                    <label
                      key={fld.id}
                      className="flex items-center gap-2 font-normal text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={groupFieldIds.includes(fld.id)}
                        onChange={(e) =>
                          setGroupFieldIds((prev) =>
                            e.target.checked
                              ? [...prev, fld.id]
                              : prev.filter((x) => x !== fld.id),
                          )
                        }
                      />
                      <span>
                        <strong>{m.name}</strong> — {fld.name} ({fld.crop},{" "}
                        {fld.village}, {fld.area} {fld.unit})
                      </span>
                    </label>
                  )),
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField label="Requested Date & Time (IST)">
            <input
              required
              type="datetime-local"
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
            />
          </FormField>
          <FormField label="Preferred Window">
            <select
              value={preferredWindow}
              onChange={(e) => setPreferredWindow(e.target.value)}
            >
              <option value="MORNING">Morning</option>
              <option value="AFTERNOON">Afternoon</option>
              <option value="EVENING">Evening</option>
              <option value="ANY">Any</option>
            </select>
          </FormField>
          <FormField label="Estimated Area (ac)">
            <input
              required
              type="number"
              min="0.1"
              step="0.1"
              value={estimatedArea}
              onChange={(e) => setEstimatedArea(e.target.value)}
            />
          </FormField>
          <FormField label="Duration (hours)">
            <input
              required
              type="number"
              min="0.5"
              step="0.5"
              value={estimatedDuration}
              onChange={(e) => setEstimatedDuration(e.target.value)}
            />
          </FormField>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 items-center">
          <FormField label="Crop / Operational Urgency (1 low – 5 critical)">
            <select value={urgency} onChange={(e) => setUrgency(e.target.value)}>
              <option value="1">1 — Routine</option>
              <option value="2">2 — Normal</option>
              <option value="3">3 — Standard</option>
              <option value="4">4 — High (sowing/harvest window)</option>
              <option value="5">5 — Critical (urgent crop risk)</option>
            </select>
          </FormField>
          <label className="flex items-center gap-2 font-normal pt-5">
            <input
              type="checkbox"
              checked={attachmentRequired}
              onChange={(e) => setAttachmentRequired(e.target.checked)}
            />
            Requires compatible attachment (e.g., Rotavator)
          </label>
        </div>

        <FormField label="Special instructions / phone notes">
          <textarea
            rows={2}
            placeholder="Access route, soil moisture note, or voice-note summary…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>

        {displayedRate && selectedService && (
          <div className="rounded-lg bg-tint px-4 py-3 text-sm flex justify-between items-center">
            <span>
              Rate snapshot ({effectiveGroupRate ? "Group rate" : "Standard"}):
            </span>
            <strong className="text-primary">
              ₹{displayedRate} / {selectedService.unit}
            </strong>
          </div>
        )}

        {(saveSingle.error || saveGroup.error) && (
          <p role="alert" className="text-danger">
            {(saveSingle.error ?? saveGroup.error)?.message}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" asChild>
            <Link to="/bookings">Cancel</Link>
          </Button>
          <Button
            disabled={
              saveSingle.isPending ||
              saveGroup.isPending ||
              (mode === "group" && groupFieldIds.length === 0)
            }
          >
            {saveSingle.isPending || saveGroup.isPending
              ? "Saving…"
              : mode === "group"
                ? `Create ${groupFieldIds.length} group booking(s)`
                : "Confirm & queue booking"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function BookingDetailsPage({ page }: { page: FeaturePage }) {
  const { id } = useParams();
  const cache = useQueryClient();
  const [modal, setModal] = useState<"cancel" | "reschedule" | "edit" | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [newDate, setNewDate] = useState("");
  const [note, setNote] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editDuration, setEditDuration] = useState("");
  const [editUrgency, setEditUrgency] = useState("3");

  const query = useQuery({
    queryKey: ["booking-detail", id],
    queryFn: () => fetchBookingDetail(id!),
    enabled: Boolean(id),
  });

  const invalidate = () => {
    void cache.invalidateQueries({ queryKey: ["booking-detail", id] });
    void cache.invalidateQueries({ queryKey: ["records"] });
    void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
  };

  const approve = useMutation({
    mutationFn: () => api(`bookings/${id}/approve`, {}),
    onSuccess: () => {
      toast.success("Booking approved into AgriQueue");
      invalidate();
    },
  });

  const cancel = useMutation({
    mutationFn: () => api(`bookings/${id}/cancel`, { reason }),
    onSuccess: () => {
      toast.success("Booking cancelled");
      setModal(null);
      setReason("");
      invalidate();
    },
  });

  const reschedule = useMutation({
    mutationFn: () =>
      api(`bookings/${id}/reschedule`, {
        reason,
        newDate: newDate
          ? new Date(newDate + ":00+05:30").toISOString()
          : undefined,
      }),
    onSuccess: () => {
      toast.success("Booking marked for rescheduling (original wait preserved)");
      setModal(null);
      setReason("");
      setNewDate("");
      invalidate();
    },
  });

  const edit = useMutation({
    mutationFn: () =>
      api(
        `bookings/${id}`,
        {
          estimatedArea: editArea || undefined,
          estimatedDuration: editDuration || undefined,
          urgency: Number(editUrgency),
          reason: reason.trim() || undefined,
        },
        "PATCH",
      ),
    onSuccess: () => {
      toast.success("Booking updated");
      setModal(null);
      setReason("");
      invalidate();
    },
  });

  const saveNote = useMutation({
    mutationFn: () => api(`bookings/${id}/notes`, { note }),
    onSuccess: () => {
      toast.success("Internal note saved");
      setNote("");
      invalidate();
    },
  });

  if (query.isPending) return <LoadingSkeleton />;
  if (query.error)
    return <ErrorState error={query.error} retry={() => void query.refetch()} />;

  const b = query.data;
  const canEdit = ["REQUESTED", "QUEUED", "RESCHEDULE_REQUIRED"].includes(
    b.status,
  );
  const canApprove = ["REQUESTED", "RESCHEDULE_REQUIRED"].includes(b.status);
  const canCancel = [
    "REQUESTED",
    "QUEUED",
    "RESCHEDULE_REQUIRED",
    "SCHEDULED",
  ].includes(b.status);
  const canReschedule = ["QUEUED", "SCHEDULED"].includes(b.status);

  return (
    <div className="grid gap-5">
      <PageHeader page={page}>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" asChild>
            <Link to="/bookings">
              <ArrowLeft size={16} /> Bookings
            </Link>
          </Button>
          {canApprove && (
            <Button
              onClick={() => approve.mutate()}
              disabled={approve.isPending}
            >
              <CheckCircle2 size={16} /> Approve to queue
            </Button>
          )}
          {canEdit && (
            <Button
              variant="outline"
              onClick={() => {
                setEditArea(b.estimatedArea);
                setEditDuration(b.estimatedDuration);
                setEditUrgency(String(b.queue?.urgency ?? 3));
                setModal("edit");
              }}
            >
              Edit
            </Button>
          )}
          {canReschedule && (
            <Button variant="outline" onClick={() => setModal("reschedule")}>
              Reschedule
            </Button>
          )}
          {canCancel && (
            <Button variant="destructive" onClick={() => setModal("cancel")}>
              <XCircle size={16} /> Cancel booking
            </Button>
          )}
        </div>
      </PageHeader>

      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-5">
        <div className="grid gap-5 content-start">
          <section className="panel p-5 grid gap-4">
            <div className="flex justify-between items-center gap-3 flex-wrap">
              <div>
                <h2 className="text-lg">
                  {b.farmer.name} · {b.service.name}
                </h2>
                <p className="muted">
                  {b.field.name} · {b.field.village}, {b.field.district} ·{" "}
                  {b.field.crop} ({b.field.season})
                </p>
              </div>
              <StatusBadge status={b.status} />
            </div>
            <dl className="grid sm:grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-secondary">Requested Date</dt>
                <dd className="font-medium">{display(b.requestedDate)}</dd>
              </div>
              <div>
                <dt className="text-secondary">Estimated Area / Duration</dt>
                <dd className="font-medium">
                  {b.estimatedArea} ac · {b.estimatedDuration} h
                </dd>
              </div>
              <div>
                <dt className="text-secondary">Applied Rate</dt>
                <dd className="font-medium">
                  {b.appliedRentalRate
                    ? `₹${b.appliedRentalRate} / ${b.service.unit}`
                    : "Pending snapshot"}
                </dd>
              </div>
              <div>
                <dt className="text-secondary">Group / Source</dt>
                <dd className="font-medium">
                  {b.group ? `${b.group.name} (Batch)` : "Individual"}
                  {b.enquiry ? ` · ${b.enquiry.source}` : ""}
                </dd>
              </div>
              {b.reason && (
                <div className="sm:col-span-2">
                  <dt className="text-secondary">Instructions / Reason</dt>
                  <dd className="font-medium">{b.reason}</dd>
                </div>
              )}
            </dl>
          </section>

          {b.queue && (
            <section className="panel p-5 grid gap-3">
              <div className="flex justify-between items-center">
                <h2>AgriQueue Priority Breakdown</h2>
                <span className="text-xl font-bold text-primary tabular-nums">
                  {b.queue.priority} / 100
                </span>
              </div>
              <p className="muted">
                Original request timestamp:{" "}
                <strong>{display(b.queue.requestedAt)}</strong> (preserved on
                reschedule)
              </p>
              {b.queue.breakdown && (
                <ul className="grid gap-1.5 text-sm list-disc pl-5">
                  {b.queue.breakdown.explanation.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="panel p-5 grid gap-3">
            <div className="flex justify-between items-center">
              <h2>Resource Allocations</h2>
              {(b.status === "QUEUED" || b.status === "RESCHEDULE_REQUIRED") && (
                <Button asChild>
                  <Link to="/schedule">Open smart scheduling →</Link>
                </Button>
              )}
            </div>
            {!b.allocations.length ? (
              <p className="muted">No machine allocated yet.</p>
            ) : (
              b.allocations.map((a) => (
                <div
                  key={a.id}
                  className="border rounded-lg p-3 flex justify-between gap-3 flex-wrap items-center"
                >
                  <div>
                    <strong>
                      {a.machineName}
                      {a.attachmentName ? ` + ${a.attachmentName}` : ""}
                    </strong>
                    <p className="muted">
                      Operator: {a.operatorName} · {display(a.scheduledStart)} →{" "}
                      {display(a.scheduledEnd)}
                    </p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
              ))
            )}
          </section>
        </div>

        <div className="grid gap-5 content-start">
          <section className="panel p-5 grid gap-3">
            <h2>Internal Notes</h2>
            <form
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (note.trim()) saveNote.mutate();
              }}
            >
              <textarea
                rows={2}
                placeholder="Add dispatch note…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button disabled={saveNote.isPending || !note.trim()}>
                <MessageSquarePlus size={15} /> Save note
              </Button>
            </form>
            {b.notes.length === 0 ? (
              <p className="muted">No notes yet.</p>
            ) : (
              <ul className="grid gap-2">
                {b.notes.map((n) => (
                  <li key={n.id} className="rounded-lg bg-background p-3 text-sm">
                    <p>{n.note}</p>
                    <span className="text-xs text-secondary">
                      {n.actor} · {display(n.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel p-5 grid gap-3">
            <h2>Status & Reschedule History</h2>
            <ol className="border-l pl-4 grid gap-3 text-sm">
              {b.statusHistory.map((h) => (
                <li key={h.id}>
                  <div className="flex gap-2 items-center flex-wrap">
                    <StatusBadge status={h.status} />
                    <span className="text-xs text-secondary">{h.actor}</span>
                  </div>
                  {h.reason && <p className="mt-1">{h.reason}</p>}
                  <time className="text-xs text-secondary">
                    {display(h.createdAt)}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      {modal === "cancel" && (
        <FormDialog title="Cancel booking" onClose={() => setModal(null)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              cancel.mutate();
            }}
          >
            <p className="muted">
              Any active resource allocation will be released immediately.
            </p>
            <FormField label="Cancellation reason (required)">
              <textarea
                required
                minLength={3}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
            {cancel.error && (
              <p role="alert" className="text-danger">
                {cancel.error.message}
              </p>
            )}
            <Button variant="destructive" disabled={cancel.isPending}>
              Confirm cancellation
            </Button>
          </form>
        </FormDialog>
      )}

      {modal === "reschedule" && (
        <FormDialog title="Reschedule booking" onClose={() => setModal(null)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              reschedule.mutate();
            }}
          >
            <p className="muted">
              Original queue request timestamp is preserved automatically.
            </p>
            <FormField label="Preferred new date (optional)">
              <input
                type="datetime-local"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
              />
            </FormField>
            <FormField label="Reason (required)">
              <textarea
                required
                minLength={3}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
            {reschedule.error && (
              <p role="alert" className="text-danger">
                {reschedule.error.message}
              </p>
            )}
            <Button disabled={reschedule.isPending}>
              Move to reschedule queue
            </Button>
          </form>
        </FormDialog>
      )}

      {modal === "edit" && (
        <FormDialog title="Edit booking" onClose={() => setModal(null)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              edit.mutate();
            }}
          >
            <FormField label="Estimated area (ac)">
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={editArea}
                onChange={(e) => setEditArea(e.target.value)}
              />
            </FormField>
            <FormField label="Duration (hours)">
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={editDuration}
                onChange={(e) => setEditDuration(e.target.value)}
              />
            </FormField>
            <FormField label="Urgency (1–5)">
              <select
                value={editUrgency}
                onChange={(e) => setEditUrgency(e.target.value)}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Note / reason">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
            {edit.error && (
              <p role="alert" className="text-danger">
                {edit.error.message}
              </p>
            )}
            <Button disabled={edit.isPending}>Save changes</Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}

function AgriQueuePage({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const [selected, setSelected] = useState<
    QueueDashboardData["items"][number] | null
  >(null);
  const [overridePriority, setOverridePriority] = useState("80");
  const [overrideReason, setOverrideReason] = useState("");
  const [search, setSearch] = useState("");

  const query = useQuery({
    queryKey: ["queue-dashboard"],
    queryFn: fetchQueueDashboard,
  });

  const recalc = useMutation({
    mutationFn: () => api("queue/recalculate", {}),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
      toast.success("Queue priorities recalculated");
    },
  });

  const override = useMutation({
    mutationFn: () =>
      api(`queue/${selected!.id}/override`, {
        priority: Number(overridePriority),
        reason: overrideReason,
      }),
    onSuccess: () => {
      toast.success("Priority override audited and saved");
      setSelected(null);
      setOverrideReason("");
      void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
    },
  });

  if (query.isPending) return <LoadingSkeleton />;
  if (query.error)
    return <ErrorState error={query.error} retry={() => void query.refetch()} />;

  const { weights, items, overrideHistory } = query.data;
  const filtered = items.filter((item) =>
    [item.farmerName, item.village, item.service, item.crop]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const eligibleCount = items.filter((i) => i.eligible).length;
  const starvationCount = items.filter(
    (i) => i.breakdown.starvationProtected,
  ).length;
  const weatherHoldCount = items.filter((i) => !i.weatherReady).length;

  return (
    <div className="grid gap-5">
      <PageHeader page={page}>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={() => recalc.mutate()}
            disabled={recalc.isPending}
          >
            <RefreshCw size={15} /> Recalculate queue
          </Button>
          <Button asChild>
            <Link to="/schedule">Open scheduling →</Link>
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="In Queue" value={items.length} />
        <StatCard label="Eligible Now" value={eligibleCount} />
        <StatCard label="Starvation Protected" value={starvationCount} />
        <StatCard label="Weather Hold" value={weatherHoldCount} />
      </div>

      <section className="panel p-4 flex flex-wrap justify-between gap-3 items-center bg-tint/40">
        <div className="text-sm">
          <strong>Formula:</strong>{" "}
          <span className="font-mono text-xs">
            Waiting ({Math.round(weights.waiting * 100)}%) + Urgency (
            {Math.round(weights.urgency * 100)}%) + Time Window (
            {Math.round(weights.timeWindow * 100)}%)
          </span>{" "}
          · Cap {weights.waitCapDays}d · Starvation boost ≥{" "}
          {weights.starvationBoostDays}d
        </div>
        <input
          type="search"
          placeholder="Filter farmer, village, crop…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </section>

      {filtered.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="panel overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>#</th>
                <th>Farmer & Field</th>
                <th>Equipment / Crop</th>
                <th>Wait</th>
                <th>Urgency</th>
                <th>Scores (W / U / T)</th>
                <th>Priority</th>
                <th>Eligibility</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((q) => (
                <tr key={q.id} className="hover:bg-background">
                  <td className="font-bold text-primary">#{q.position}</td>
                  <td>
                    <Link
                      className="font-semibold text-primary hover:underline"
                      to={`/bookings/${q.bookingId}`}
                    >
                      {q.farmerName}
                    </Link>
                    <div className="text-xs text-secondary">
                      {q.village} · {q.field}
                    </div>
                  </td>
                  <td>
                    <div>{q.service}</div>
                    <div className="text-xs text-secondary">{q.crop}</div>
                  </td>
                  <td>
                    <div className="tabular-nums font-medium">
                      {q.breakdown.waitingDays} d
                    </div>
                    {q.breakdown.starvationProtected && (
                      <span className="text-[11px] text-amber-800 font-semibold">
                        Protected
                      </span>
                    )}
                    {q.rescheduled && (
                      <span className="block text-[11px] text-info">
                        Wait kept
                      </span>
                    )}
                  </td>
                  <td className="tabular-nums">{q.urgency} / 5</td>
                  <td className="text-xs tabular-nums">
                    <div>
                      W: <strong>{q.breakdown.waitingScore}</strong> · U:{" "}
                      <strong>{q.breakdown.urgencyScore}</strong> · T:{" "}
                      <strong>{q.breakdown.timeWindowScore}</strong>
                    </div>
                    <div className="text-secondary mt-0.5 max-w-xs">
                      {q.breakdown.explanation[0]}
                    </div>
                  </td>
                  <td>
                    <span className="text-lg font-bold tabular-nums">
                      {q.priority}
                    </span>
                    {q.overrideReason && (
                      <span className="block text-[11px] text-accent font-semibold">
                        Override
                      </span>
                    )}
                  </td>
                  <td>
                    <StatusBadge
                      status={q.eligible ? "READY" : "WAITING"}
                    />
                    <div className="text-xs text-secondary mt-1">
                      {q.eligibilityReason}
                    </div>
                  </td>
                  <td>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSelected(q);
                        setOverridePriority(String(q.priority));
                        setOverrideReason(q.overrideReason ?? "");
                      }}
                    >
                      <ShieldAlert size={14} /> Override
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {overrideHistory.length > 0 && (
        <section className="panel p-5 grid gap-3">
          <h2>Dispatcher Override Audit History</h2>
          <ul className="grid gap-2 text-sm">
            {overrideHistory.map((h) => (
              <li
                key={h.id}
                className="flex justify-between gap-3 flex-wrap border-b pb-2 last:border-b-0"
              >
                <div>
                  <strong>{h.payload?.farmer ?? "Queue entry"}</strong>:{" "}
                  {h.payload?.previousPriority} →{" "}
                  <strong>{h.payload?.newPriority}</strong>
                  <span className="text-secondary"> · {h.reason}</span>
                </div>
                <span className="text-xs text-secondary">
                  {h.actor} · {display(h.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selected && (
        <FormDialog
          title={`Override priority — ${selected.farmerName}`}
          onClose={() => setSelected(null)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              override.mutate();
            }}
          >
            <p className="muted">
              Current score: {selected.priority}. Note: overrides never bypass
              machine, attachment, or operator availability constraints.
            </p>
            <ul className="text-xs bg-background p-3 rounded-lg grid gap-1">
              {selected.breakdown.explanation.map((line) => (
                <li key={line}>• {line}</li>
              ))}
            </ul>
            <FormField label="New priority (0–100)">
              <input
                required
                type="number"
                min={0}
                max={100}
                value={overridePriority}
                onChange={(e) => setOverridePriority(e.target.value)}
              />
            </FormField>
            <FormField label="Mandatory reason (audited)">
              <textarea
                required
                minLength={5}
                rows={3}
                placeholder="Explain why priority is being manually adjusted…"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
            </FormField>
            {override.error && (
              <p role="alert" className="text-danger">
                {override.error.message}
              </p>
            )}
            <Button disabled={override.isPending}>Apply audited override</Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}

export function Page({ page }: { page: FeaturePage }) {
  if (page.path === "/bookings/new") return <CreateBookingPage page={page} />;
  if (page.path === "/bookings/:id") return <BookingDetailsPage page={page} />;
  if (page.path === "/queue") return <AgriQueuePage page={page} />;
  return <ResourcePage page={page} useRecords={useRecords} options={options} />;
}
