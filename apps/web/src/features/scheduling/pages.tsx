import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Sparkles,
  Check,
  X,
  Plus,
  TriangleAlert,
  UserX,
  Wrench,
  CalendarDays,
  Tractor,
  Users,
} from "lucide-react";
import type { ScheduleRecommendation, Row } from "@agriflow/shared";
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
import {
  fetchScheduleBoard,
  runSmartRecommendations,
  fetchDisruptions,
} from "./api";

const Calendar = lazy(() =>
  import("@/components/shared/CalendarContainer").then((m) => ({
    default: m.CalendarContainer,
  })),
);

function SchedulingPage({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const [view, setView] = useState<"calendar" | "machines" | "operators">(
    "calendar",
  );
  const [manualOpen, setManualOpen] = useState(false);
  const [rejectTarget, setRejectTarget] =
    useState<ScheduleRecommendation | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [recommendations, setRecommendations] = useState<
    ScheduleRecommendation[]
  >([]);
  const [skipped, setSkipped] = useState<
    Array<{ bookingId: string; farmerName: string; reason: string }>
  >([]);

  // Manual assign state
  const [bookingId, setBookingId] = useState("");
  const [equipmentId, setEquipmentId] = useState("");
  const [attachmentId, setAttachmentId] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [start, setStart] = useState("2026-07-10T09:00");
  const [end, setEnd] = useState("2026-07-10T12:00");

  const board = useQuery({
    queryKey: ["schedule-board"],
    queryFn: fetchScheduleBoard,
  });

  const refresh = () => {
    void cache.invalidateQueries({ queryKey: ["schedule-board"] });
    void cache.invalidateQueries({ queryKey: ["records"] });
    void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
  };

  const recommend = useMutation({
    mutationFn: () => runSmartRecommendations(),
    onSuccess: (data) => {
      setRecommendations(data.recommendations);
      setSkipped(data.skipped);
      toast.success(
        `Generated ${data.recommendations.length} scheduling recommendation(s)`,
      );
    },
  });

  const confirm = useMutation({
    mutationFn: (payload: {
      bookingId: string;
      equipmentId: string;
      attachmentId?: string;
      operatorId: string;
      scheduledStart: string;
      scheduledEnd: string;
    }) => api<{ allocationId: string; jobId: string }>("schedule", payload),
    onSuccess: (_res, vars) => {
      toast.success("Allocation confirmed and field job created");
      setRecommendations((prev) =>
        prev.filter((r) => r.bookingId !== vars.bookingId),
      );
      setManualOpen(false);
      refresh();
    },
  });

  const reject = useMutation({
    mutationFn: () =>
      api("schedule/reject", {
        bookingId: rejectTarget!.bookingId,
        equipmentId: rejectTarget!.machineId,
        operatorId: rejectTarget!.operatorId,
        reason: rejectReason,
      }),
    onSuccess: () => {
      toast.success("Recommendation rejected and logged");
      setRecommendations((prev) =>
        prev.filter((r) => r.bookingId !== rejectTarget!.bookingId),
      );
      setRejectTarget(null);
      setRejectReason("");
    },
  });

  if (board.isPending) return <LoadingSkeleton />;
  if (board.error)
    return (
      <ErrorState error={board.error} retry={() => void board.refetch()} />
    );

  const data = board.data;
  const calendarRows: Row[] = data.allocations.map((a) => ({
    id: a.id,
    title: `${a.machineName} · ${a.farmerName}`,
    status: a.status,
    createdAt: a.scheduledStart,
    values: {
      Machine: a.machineName,
      Operator: a.operatorName,
      Start: a.scheduledStart,
      End: a.scheduledEnd,
    },
  }));
  const availableMachines = data.machines.filter(
    (m) => m.status === "AVAILABLE",
  ).length;
  const selectedMachine = data.machines.find((m) => m.id === equipmentId);

  return (
    <div className="grid gap-5">
      <PageHeader page={page}>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={() => setManualOpen(true)}
            disabled={!data.pendingBookings.length}
          >
            <Plus size={15} /> Manual assign
          </Button>
          <Button
            onClick={() => recommend.mutate()}
            disabled={recommend.isPending}
          >
            <Sparkles size={15} />{" "}
            {recommend.isPending ? "Computing…" : "Recommend assignments"}
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Active Allocations" value={data.allocations.length} />
        <StatCard
          label="Pending Queue Bookings"
          value={data.pendingBookings.length}
        />
        <StatCard label="Available Machines" value={availableMachines} />
        <StatCard
          label="Conflict Warnings"
          value={data.conflictWarnings.length}
        />
      </div>

      {data.conflictWarnings.length > 0 && (
        <section
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 grid gap-1.5"
        >
          <strong className="flex items-center gap-2 text-amber-900">
            <TriangleAlert size={16} /> Active scheduling / buffer warnings
          </strong>
          {data.conflictWarnings.map((w, i) => (
            <p key={i} className="text-sm text-amber-900">
              • {w.message}
            </p>
          ))}
        </section>
      )}

      {(recommendations.length > 0 || skipped.length > 0) && (
        <section className="panel p-5 grid gap-4 border-primary/40">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <div>
              <h2>Pending Smart Scheduling Recommendations</h2>
              <p className="muted">
                Every allocation requires dispatcher confirmation and is
                validated inside a Serializable database transaction.
              </p>
            </div>
            <Button
              variant="ghost"
              onClick={() => {
                setRecommendations([]);
                setSkipped([]);
              }}
            >
              Clear
            </Button>
          </div>
          {confirm.error && (
            <p role="alert" className="text-danger font-medium">
              {confirm.error.message}
            </p>
          )}
          <div className="grid gap-3">
            {recommendations.map((rec) => (
              <article
                key={rec.bookingId}
                className="border rounded-xl p-4 grid gap-3 bg-background/50"
              >
                <div className="flex justify-between gap-3 flex-wrap items-start">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-base">{rec.farmerName}</strong>
                      <StatusBadge status={`Priority ${rec.priorityScore}`} />
                      <span className="text-xs text-secondary">
                        Queue #{rec.queuePosition} · Match {rec.score}/100
                      </span>
                    </div>
                    <p className="muted mt-0.5">
                      {rec.serviceName} · {rec.fieldName}, {rec.villageName}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setRejectTarget(rec)}
                    >
                      <X size={14} /> Reject
                    </Button>
                    <Button
                      disabled={confirm.isPending}
                      onClick={() =>
                        confirm.mutate({
                          bookingId: rec.bookingId,
                          equipmentId: rec.machineId,
                          attachmentId: rec.attachmentId ?? undefined,
                          operatorId: rec.operatorId,
                          scheduledStart: rec.scheduledStart,
                          scheduledEnd: rec.scheduledEnd,
                        })
                      }
                    >
                      <Check size={14} /> Confirm allocation
                    </Button>
                  </div>
                </div>
                <div className="grid sm:grid-cols-4 gap-2 text-sm bg-white p-3 rounded-lg border">
                  <div>
                    <span className="text-xs text-secondary block">
                      Machine
                    </span>
                    <strong>{rec.machineName}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-secondary block">
                      Attachment
                    </span>
                    <strong>{rec.attachmentName ?? "None required"}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-secondary block">
                      Operator
                    </span>
                    <strong>{rec.operatorName}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-secondary block">Window</span>
                    <strong>
                      {display(rec.scheduledStart)} →{" "}
                      {display(rec.scheduledEnd)}
                    </strong>
                  </div>
                </div>
                <ul className="text-xs text-secondary grid gap-1 list-disc pl-5">
                  {rec.reasons.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                {rec.alternatives.length > 0 && (
                  <details className="text-xs">
                    <summary className="cursor-pointer font-semibold text-primary">
                      View {rec.alternatives.length} alternative option(s)
                    </summary>
                    <div className="grid gap-2 mt-2">
                      {rec.alternatives.map((alt, i) => (
                        <div
                          key={i}
                          className="flex justify-between gap-2 flex-wrap items-center bg-white border rounded-lg p-2"
                        >
                          <span>
                            <strong>{alt.machineName}</strong>
                            {alt.attachmentName
                              ? ` + ${alt.attachmentName}`
                              : ""}{" "}
                            · {alt.operatorName} · {display(alt.scheduledStart)}{" "}
                            ({alt.score}/100)
                          </span>
                          <Button
                            variant="outline"
                            disabled={confirm.isPending}
                            onClick={() =>
                              confirm.mutate({
                                bookingId: rec.bookingId,
                                equipmentId: alt.machineId,
                                attachmentId: alt.attachmentId ?? undefined,
                                operatorId: alt.operatorId,
                                scheduledStart: alt.scheduledStart,
                                scheduledEnd: alt.scheduledEnd,
                              })
                            }
                          >
                            Use alternative
                          </Button>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </article>
            ))}
          </div>
          {skipped.length > 0 && (
            <div className="text-xs text-amber-900 bg-amber-50 rounded-lg p-3">
              <strong>Skipped bookings ({skipped.length}):</strong>
              {skipped.map((s) => (
                <div key={s.bookingId}>
                  • {s.farmerName}: {s.reason}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="flex gap-2 border-b pb-2 flex-wrap">
        <Button
          variant={view === "calendar" ? "default" : "outline"}
          onClick={() => setView("calendar")}
        >
          <CalendarDays size={15} /> Day / Week Calendar
        </Button>
        <Button
          variant={view === "machines" ? "default" : "outline"}
          onClick={() => setView("machines")}
        >
          <Tractor size={15} /> Machine-wise Schedule
        </Button>
        <Button
          variant={view === "operators" ? "default" : "outline"}
          onClick={() => setView("operators")}
        >
          <Users size={15} /> Operator-wise Schedule
        </Button>
      </div>

      {view === "calendar" && (
        <Suspense fallback={<LoadingSkeleton />}>
          <Calendar rows={calendarRows} />
        </Suspense>
      )}

      {view === "machines" && (
        <div className="grid md:grid-cols-2 gap-3">
          {data.machines.map((m) => {
            const allocs = data.allocations.filter((a) => a.machineId === m.id);
            return (
              <section key={m.id} className="panel p-4 grid gap-2">
                <div className="flex justify-between items-center gap-2">
                  <div>
                    <strong>{m.name}</strong>
                    <span className="text-xs text-secondary block">
                      {m.type} · {m.registration} · {m.engineHours} h
                    </span>
                  </div>
                  <StatusBadge status={m.status} />
                </div>
                {allocs.length === 0 ? (
                  <p className="text-xs text-secondary">
                    No active assignments.
                  </p>
                ) : (
                  allocs.map((a) => (
                    <div
                      key={a.id}
                      className="text-xs rounded-lg bg-tint/60 p-2.5"
                    >
                      <strong>{a.farmerName}</strong> ({a.villageName}) ·{" "}
                      {a.operatorName}
                      <div className="text-secondary mt-0.5">
                        {display(a.scheduledStart)} → {display(a.scheduledEnd)}
                      </div>
                    </div>
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}

      {view === "operators" && (
        <div className="grid md:grid-cols-2 gap-3">
          {data.operators.map((op) => {
            const allocs = data.allocations.filter(
              (a) => a.operatorId === op.id,
            );
            const blocks = data.availability.filter(
              (b) => b.operatorId === op.id,
            );
            return (
              <section key={op.id} className="panel p-4 grid gap-2">
                <div className="flex justify-between items-center">
                  <div>
                    <strong>{op.name}</strong>
                    <span className="text-xs text-secondary block">
                      {allocs.length} active slot(s) · {blocks.length} shift
                      record(s)
                    </span>
                  </div>
                  <StatusBadge status={op.active ? "AVAILABLE" : "OFF"} />
                </div>
                {allocs.map((a) => (
                  <div key={a.id} className="text-xs rounded-lg bg-blue-50 p-2.5">
                    <strong>{a.machineName}</strong> → {a.farmerName} (
                    {a.villageName})
                    <div className="text-secondary mt-0.5">
                      {display(a.scheduledStart)} → {display(a.scheduledEnd)}
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}

      <section className="panel p-5 grid gap-3">
        <h2>Village Travel Buffers</h2>
        {data.travelTimes.length === 0 ? (
          <p className="muted">
            Using default 30-minute inter-village travel buffer.
          </p>
        ) : (
          <div className="flex gap-2 flex-wrap">
            {data.travelTimes.map((t) => (
              <span
                key={t.id}
                className="rounded-full bg-background border px-3 py-1 text-xs"
              >
                {t.origin} ↔ {t.destination}: <strong>{t.minutes} min</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {manualOpen && (
        <FormDialog
          title="Manual Resource Assignment"
          onClose={() => setManualOpen(false)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              confirm.mutate({
                bookingId,
                equipmentId,
                attachmentId: attachmentId || undefined,
                operatorId,
                scheduledStart: new Date(start + ":00+05:30").toISOString(),
                scheduledEnd: new Date(end + ":00+05:30").toISOString(),
              });
            }}
          >
            <p className="muted">
              Manual assignments pass through the exact same conflict,
              compatibility, and travel-buffer checks.
            </p>
            <FormField label="Booking">
              <select
                required
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
              >
                <option value="">Select queued booking…</option>
                {data.pendingBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.farmerName} · {b.serviceName} ({b.villageName}) [P
                    {b.priority}]
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Machine">
              <select
                required
                value={equipmentId}
                onChange={(e) => {
                  setEquipmentId(e.target.value);
                  setAttachmentId("");
                }}
              >
                <option value="">Select machine…</option>
                {data.machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Attachment (optional)">
              <select
                value={attachmentId}
                onChange={(e) => setAttachmentId(e.target.value)}
              >
                <option value="">None</option>
                {data.attachments.map((att) => {
                  const compat =
                    !selectedMachine ||
                    selectedMachine.compatibleAttachmentIds.includes(att.id);
                  return (
                    <option key={att.id} value={att.id}>
                      {att.name} ({att.status}
                      {!compat ? " · Incompatible" : ""})
                    </option>
                  );
                })}
              </select>
            </FormField>
            <FormField label="Operator">
              <select
                required
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
              >
                <option value="">Select operator…</option>
                {data.operators.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name} ({op.activeAllocations} active)
                  </option>
                ))}
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Start (IST)">
                <input
                  required
                  type="datetime-local"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </FormField>
              <FormField label="End (IST)">
                <input
                  required
                  type="datetime-local"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </FormField>
            </div>
            {confirm.error && (
              <p role="alert" className="text-danger">
                {confirm.error.message}
              </p>
            )}
            <Button disabled={confirm.isPending}>Validate & Confirm</Button>
          </form>
        </FormDialog>
      )}

      {rejectTarget && (
        <FormDialog
          title="Reject Recommendation"
          onClose={() => setRejectTarget(null)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              reject.mutate();
            }}
          >
            <FormField label="Reason">
              <textarea
                required
                minLength={3}
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </FormField>
            <Button disabled={reject.isPending}>Confirm rejection</Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}

function AvailabilityPage({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [operatorId, setOperatorId] = useState("");
  const [startsAt, setStartsAt] = useState("2026-07-10T06:00");
  const [endsAt, setEndsAt] = useState("2026-07-10T18:00");
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState("");

  const board = useQuery({
    queryKey: ["schedule-board"],
    queryFn: fetchScheduleBoard,
  });

  const save = useMutation({
    mutationFn: () =>
      api("operators/availability", {
        operatorId,
        startsAt: new Date(startsAt + ":00+05:30").toISOString(),
        endsAt: new Date(endsAt + ":00+05:30").toISOString(),
        available,
        reason: reason.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success("Operator availability updated");
      setOpen(false);
      setReason("");
      void cache.invalidateQueries({ queryKey: ["schedule-board"] });
    },
  });

  if (board.isPending) return <LoadingSkeleton />;
  if (board.error)
    return (
      <ErrorState error={board.error} retry={() => void board.refetch()} />
    );

  return (
    <div className="grid gap-5">
      <PageHeader page={page}>
        <Button onClick={() => setOpen(true)}>
          <Plus size={15} /> Set availability
        </Button>
      </PageHeader>
      {board.data.availability.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="panel overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>Operator</th>
                <th>Start</th>
                <th>End</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {board.data.availability.map((row) => (
                <tr key={row.id}>
                  <td className="font-semibold">{row.operatorName}</td>
                  <td>{display(row.startsAt)}</td>
                  <td>{display(row.endsAt)}</td>
                  <td>
                    <StatusBadge status={row.available ? "AVAILABLE" : "OFF"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <FormDialog
          title="Set Operator Shift or Leave"
          onClose={() => setOpen(false)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            <FormField label="Operator">
              <select
                required
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
              >
                <option value="">Select operator…</option>
                {board.data.operators.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Type">
              <select
                value={available ? "true" : "false"}
                onChange={(e) => setAvailable(e.target.value === "true")}
              >
                <option value="true">Available shift</option>
                <option value="false">Unavailable / Leave</option>
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Start (IST)">
                <input
                  required
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                />
              </FormField>
              <FormField label="End (IST)">
                <input
                  required
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Reason (optional)">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Shift note or leave reason…"
              />
            </FormField>
            {save.error && (
              <p role="alert" className="text-danger">
                {save.error.message}
              </p>
            )}
            <Button disabled={save.isPending}>Save availability</Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}

function DisruptionsPage({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const [modal, setModal] = useState<"breakdown" | "operator" | null>(null);
  const [equipmentId, setEquipmentId] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [from, setFrom] = useState("2026-07-10T06:00");
  const [until, setUntil] = useState("2026-07-10T18:00");
  const [reason, setReason] = useState("");
  const [opAffected, setOpAffected] = useState<
    Array<{
      allocationId: string;
      bookingId: string;
      farmerName: string;
      villageName: string;
      machineName: string;
      scheduledStart: string;
      scheduledEnd: string;
      replacements: Array<{ operatorId: string; operatorName: string }>;
    }>
  >([]);

  const disruptions = useQuery({
    queryKey: ["disruptions"],
    queryFn: fetchDisruptions,
  });
  const board = useQuery({
    queryKey: ["schedule-board"],
    queryFn: fetchScheduleBoard,
  });

  const refresh = () => {
    void cache.invalidateQueries({ queryKey: ["disruptions"] });
    void cache.invalidateQueries({ queryKey: ["schedule-board"] });
    void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
  };

  const reportBreakdown = useMutation({
    mutationFn: () =>
      api<{
        breakdownId: string;
        affectedBookingIds: string[];
        recommendations: ScheduleRecommendation[];
      }>("schedule/events/breakdown", {
        equipmentId,
        unavailableFrom: new Date(from + ":00+05:30").toISOString(),
        expectedAvailableAt: until
          ? new Date(until + ":00+05:30").toISOString()
          : undefined,
        reason,
      }),
    onSuccess: (res) => {
      toast.success(
        `Breakdown handled: ${res.data.affectedBookingIds.length} booking(s) flagged for rescheduling`,
      );
      setModal(null);
      setReason("");
      refresh();
    },
  });

  const reportOperatorOff = useMutation({
    mutationFn: () =>
      api<{
        availabilityId: string;
        affected: typeof opAffected;
      }>("schedule/events/operator-unavailable", {
        operatorId,
        startTime: new Date(from + ":00+05:30").toISOString(),
        endTime: new Date(until + ":00+05:30").toISOString(),
        reason,
      }),
    onSuccess: (res) => {
      setOpAffected(res.data.affected);
      toast.success(
        `Operator marked off: ${res.data.affected.length} allocation(s) need reassignment`,
      );
      setModal(null);
      setReason("");
      refresh();
    },
  });

  const reassign = useMutation({
    mutationFn: (vars: {
      allocationId: string;
      operatorId: string;
      reason: string;
    }) =>
      api(`schedule/allocations/${vars.allocationId}/reassign`, {
        operatorId: vars.operatorId,
        reason: vars.reason,
      }),
    onSuccess: (_res, vars) => {
      toast.success("Operator reassigned and notified");
      setOpAffected((prev) =>
        prev.filter((a) => a.allocationId !== vars.allocationId),
      );
      refresh();
    },
  });

  if (disruptions.isPending || board.isPending) return <LoadingSkeleton />;
  if (disruptions.error)
    return (
      <ErrorState
        error={disruptions.error}
        retry={() => void disruptions.refetch()}
      />
    );

  const d = disruptions.data;

  return (
    <div className="grid gap-5">
      <PageHeader page={page}>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => setModal("operator")}>
            <UserX size={15} /> Operator unavailable
          </Button>
          <Button variant="destructive" onClick={() => setModal("breakdown")}>
            <Wrench size={15} /> Report machine breakdown
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Breakdowns" value={d.breakdowns.length} />
        <StatCard label="Operator Leave Blocks" value={d.operatorBlocks.length} />
        <StatCard
          label="Bookings Awaiting Reschedule"
          value={d.affectedBookings.length}
        />
        <StatCard label="Reschedule Events" value={d.reschedules.length} />
      </div>

      {opAffected.length > 0 && (
        <section className="panel p-5 grid gap-3 border-amber-300 bg-amber-50/40">
          <h2>Operator Reassignment Proposals</h2>
          {opAffected.map((a) => (
            <div
              key={a.allocationId}
              className="bg-white border rounded-lg p-3 grid gap-2"
            >
              <div>
                <strong>
                  {a.farmerName} · {a.machineName}
                </strong>
                <span className="text-xs text-secondary block">
                  {a.villageName} · {display(a.scheduledStart)} →{" "}
                  {display(a.scheduledEnd)}
                </span>
              </div>
              <div className="flex gap-2 flex-wrap">
                {a.replacements.length === 0 ? (
                  <span className="text-xs text-danger">
                    No free replacement operator found in this window.
                  </span>
                ) : (
                  a.replacements.slice(0, 4).map((rep) => (
                    <Button
                      key={rep.operatorId}
                      variant="outline"
                      disabled={reassign.isPending}
                      onClick={() =>
                        reassign.mutate({
                          allocationId: a.allocationId,
                          operatorId: rep.operatorId,
                          reason: "Dispatcher confirmed replacement operator",
                        })
                      }
                    >
                      Assign {rep.operatorName}
                    </Button>
                  ))
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="panel p-5 grid gap-3">
        <div className="flex justify-between items-center">
          <h2>Bookings Flagged for Rescheduling</h2>
          <Button asChild>
            <Link to="/schedule">Allocate replacements →</Link>
          </Button>
        </div>
        {d.affectedBookings.length === 0 ? (
          <p className="muted">No bookings currently require rescheduling.</p>
        ) : (
          <div className="grid gap-2">
            {d.affectedBookings.map((b) => (
              <div
                key={b.id}
                className="flex justify-between gap-3 flex-wrap border rounded-lg p-3 text-sm"
              >
                <div>
                  <Link
                    to={`/bookings/${b.id}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {b.farmerName}
                  </Link>{" "}
                  · {b.service} ({b.village}, {b.crop})
                  <div className="text-xs text-secondary">
                    {b.reason} · Wait timestamp preserved:{" "}
                    {display(b.preservedRequestedAt)}
                  </div>
                </div>
                <StatusBadge status={`Priority ${b.priority}`} />
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="panel p-5 grid gap-3">
          <h2>Machine Breakdowns</h2>
          {d.breakdowns.length === 0 ? (
            <p className="muted">No breakdowns recorded.</p>
          ) : (
            d.breakdowns.map((b) => (
              <div
                key={b.id}
                className="border rounded-lg p-3 flex justify-between gap-2 text-sm"
              >
                <div>
                  <strong>{b.equipmentName}</strong>
                  <div className="text-xs text-secondary">
                    {b.reason} · {display(b.reportedAt)}
                    {b.mechanic ? ` · Mechanic: ${b.mechanic}` : ""}
                  </div>
                </div>
                <StatusBadge status={b.status} />
              </div>
            ))
          )}
        </section>

        <section className="panel p-5 grid gap-3">
          <h2>Reschedule Audit History</h2>
          {d.reschedules.length === 0 ? (
            <p className="muted">No rescheduling events yet.</p>
          ) : (
            <ol className="border-l pl-4 grid gap-3 text-sm">
              {d.reschedules.map((r) => (
                <li key={r.id}>
                  <strong>{r.farmerName}</strong> — {r.reason}
                  <div className="text-xs text-secondary">
                    {r.actor} · {display(r.createdAt)}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {modal === "breakdown" && (
        <FormDialog
          title="Report Machine Breakdown"
          onClose={() => setModal(null)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              reportBreakdown.mutate();
            }}
          >
            <p className="muted">
              Marks machine unavailable, releases intersecting allocations, and
              flags affected bookings while preserving their queue priority.
            </p>
            <FormField label="Machine">
              <select
                required
                value={equipmentId}
                onChange={(e) => setEquipmentId(e.target.value)}
              >
                <option value="">Select machine…</option>
                {d.equipment.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Unavailable from (IST)">
                <input
                  required
                  type="datetime-local"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </FormField>
              <FormField label="Expected back (optional)">
                <input
                  type="datetime-local"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Description">
              <textarea
                required
                minLength={3}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
            {reportBreakdown.error && (
              <p role="alert" className="text-danger">
                {reportBreakdown.error.message}
              </p>
            )}
            <Button variant="destructive" disabled={reportBreakdown.isPending}>
              Mark unavailable & release slots
            </Button>
          </form>
        </FormDialog>
      )}

      {modal === "operator" && (
        <FormDialog
          title="Mark Operator Unavailable"
          onClose={() => setModal(null)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              reportOperatorOff.mutate();
            }}
          >
            <FormField label="Operator">
              <select
                required
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
              >
                <option value="">Select operator…</option>
                {board.data?.operators.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name}
                  </option>
                ))}
              </select>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Start (IST)">
                <input
                  required
                  type="datetime-local"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </FormField>
              <FormField label="End (IST)">
                <input
                  required
                  type="datetime-local"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Reason">
              <input
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Sick leave, personal emergency…"
              />
            </FormField>
            {reportOperatorOff.error && (
              <p role="alert" className="text-danger">
                {reportOperatorOff.error.message}
              </p>
            )}
            <Button disabled={reportOperatorOff.isPending}>
              Find affected bookings & replacements
            </Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}

export function Page({ page }: { page: FeaturePage }) {
  if (page.path === "/availability") return <AvailabilityPage page={page} />;
  if (page.path === "/disruptions") return <DisruptionsPage page={page} />;
  return <SchedulingPage page={page} />;
}
