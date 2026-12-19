import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CloudRain, CalendarClock, SlidersHorizontal, Plus } from "lucide-react";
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

type WeatherOverview = {
  defaultThresholdMm: number;
  records: Array<{
    id: string;
    villageId: string;
    villageName: string;
    millimeters: string;
    measuredAt: string;
    recordedBy: string;
  }>;
  rules: Array<{
    id: string;
    cropId: string;
    cropName: string;
    thresholdMm: string;
    windowDays: number;
  }>;
  impactedBookings: Array<{
    bookingId: string;
    farmerName: string;
    villageName: string;
    fieldName: string;
    cropName: string;
    serviceName: string;
    status: string;
    requestedDate: string;
    cumulativeRainMm: number;
    thresholdMm: number;
    windowDays: number;
    fieldCondition: string;
    needsReview: boolean;
    hasActiveAllocation: boolean;
    suggestedAlternativeSlots: string[];
    originalRequestedAt: string;
  }>;
  villages: Array<{ id: string; name: string }>;
  crops: Array<{
    id: string;
    name: string;
    thresholdMm: string | null;
    windowDays: number | null;
  }>;
};

export function Page({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const [rainOpen, setRainOpen] = useState(false);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rescheduleReason, setRescheduleReason] = useState(
    "Heavy rainfall — soil unsuitable for machinery",
  );
  const [villageId, setVillageId] = useState("");
  const [measuredAt, setMeasuredAt] = useState("2026-07-09T09:00");
  const [mm, setMm] = useState("105");
  const [cropId, setCropId] = useState("");
  const [thresholdMm, setThresholdMm] = useState("100");
  const [windowDays, setWindowDays] = useState("7");

  const overview = useQuery({
    queryKey: ["weather-overview"],
    queryFn: async () => (await api<WeatherOverview>("weather/overview")).data,
  });

  const refresh = () => {
    void cache.invalidateQueries({ queryKey: ["weather-overview"] });
    void cache.invalidateQueries({ queryKey: ["queue-dashboard"] });
    void cache.invalidateQueries({ queryKey: ["records"] });
  };

  const saveRain = useMutation({
    mutationFn: () =>
      api<{ id: string; thresholdExceeded: boolean; affectedCount: number }>(
        "weather",
        {
          villageId,
          millimeters: Number(mm),
          measuredAt: new Date(measuredAt + ":00+05:30").toISOString(),
        },
      ),
    onSuccess: (res) => {
      toast.success(
        res.data.thresholdExceeded
          ? `Rainfall recorded — ${res.data.affectedCount} booking(s) flagged for review`
          : "Rainfall recorded",
      );
      setRainOpen(false);
      refresh();
    },
  });

  const saveRule = useMutation({
    mutationFn: () =>
      api("weather/rules", {
        cropId,
        thresholdMm: Number(thresholdMm),
        windowDays: Number(windowDays),
      }),
    onSuccess: () => {
      toast.success("Crop rainfall threshold updated");
      setRuleOpen(false);
      refresh();
    },
  });

  const approveReschedule = useMutation({
    mutationFn: () =>
      api<{ rescheduledCount: number }>("weather/reschedule", {
        bookingIds: selectedIds,
        reason: rescheduleReason,
      }),
    onSuccess: (res) => {
      toast.success(
        `Rescheduled ${res.data.rescheduledCount} booking(s) — original queue timestamps preserved`,
      );
      setSelectedIds([]);
      refresh();
    },
  });

  if (overview.isPending) return <LoadingSkeleton />;
  if (overview.error)
    return (
      <ErrorState
        error={overview.error}
        retry={() => void overview.refetch()}
      />
    );

  const d = overview.data;

  return (
    <div className="grid gap-5">
      <PageHeader page={page}>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => setRuleOpen(true)}>
            <SlidersHorizontal size={15} /> Configure threshold
          </Button>
          <Button onClick={() => setRainOpen(true)}>
            <Plus size={15} /> Record rainfall
          </Button>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Rainfall Readings"
          value={d.records.length}
          icon={<CloudRain className="text-primary" size={18} />}
        />
        <StatCard
          label="Affected Bookings"
          value={d.impactedBookings.length}
        />
        <StatCard
          label="Needs Dispatcher Review"
          value={d.impactedBookings.filter((b) => b.needsReview).length}
        />
        <StatCard
          label="Default Threshold"
          value={`${d.defaultThresholdMm} mm`}
        />
      </div>

      <section className="panel p-5 grid gap-3">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div>
            <h2>Crop Rainfall Threshold Rules</h2>
            <p className="muted">
              Threshold checks are configurable per crop — bookings are never
              auto-cancelled.
            </p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {d.rules.map((r) => (
            <span
              key={r.id}
              className="rounded-lg bg-tint px-3 py-2 text-sm text-primary"
            >
              <strong>{r.cropName}:</strong> {r.thresholdMm} mm over{" "}
              {r.windowDays} days
            </span>
          ))}
        </div>
      </section>

      <section className="panel p-5 grid gap-4">
        <div className="flex justify-between items-center flex-wrap gap-3">
          <div>
            <h2>Affected Bookings (Dispatcher Review)</h2>
            <p className="muted">
              Select bookings to move to the reschedule queue while keeping
              their original AgriQueue waiting timestamps.
            </p>
          </div>
          {selectedIds.length > 0 && (
            <div className="flex gap-2 items-center flex-wrap">
              <input
                placeholder="Reschedule reason…"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
              />
              <Button
                disabled={approveReschedule.isPending}
                onClick={() => approveReschedule.mutate()}
              >
                <CalendarClock size={15} /> Approve reschedule (
                {selectedIds.length})
              </Button>
            </div>
          )}
        </div>
        {d.impactedBookings.length === 0 ? (
          <p className="muted">
            No bookings currently exceed crop rainfall thresholds.
          </p>
        ) : (
          <div className="grid gap-3">
            {d.impactedBookings.map((b) => (
              <div
                key={b.bookingId}
                className="border rounded-xl p-4 flex gap-3 items-start justify-between flex-wrap"
              >
                <label className="flex items-start gap-3 font-normal min-w-0">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(b.bookingId)}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked
                          ? [...prev, b.bookingId]
                          : prev.filter((x) => x !== b.bookingId),
                      )
                    }
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/bookings/${b.bookingId}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {b.farmerName}
                      </Link>
                      <StatusBadge status={b.status} />
                      <span className="text-xs font-semibold text-danger">
                        {b.cumulativeRainMm} mm / {b.thresholdMm} mm threshold
                      </span>
                    </div>
                    <p className="text-sm text-secondary mt-0.5">
                      {b.villageName} · {b.fieldName} ({b.cropName}) ·{" "}
                      {b.serviceName}
                    </p>
                    <p className="text-xs text-amber-900 mt-1">
                      Condition: {b.fieldCondition} · Original request kept:{" "}
                      {display(b.originalRequestedAt)}
                    </p>
                    <p className="text-xs text-secondary mt-1">
                      Suggested alternative slots:{" "}
                      {b.suggestedAlternativeSlots
                        .map((s) => display(s))
                        .join(" | ")}
                    </p>
                  </div>
                </label>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel overflow-auto">
        <div className="p-4 border-b">
          <h2>Rainfall Log</h2>
        </div>
        {d.records.length === 0 ? (
          <EmptyState />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>Village</th>
                <th>Rainfall</th>
                <th>Measured at</th>
                <th>Recorded by</th>
              </tr>
            </thead>
            <tbody>
              {d.records.map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold">{r.villageName}</td>
                  <td className="tabular-nums font-semibold">
                    {r.millimeters} mm
                  </td>
                  <td>{display(r.measuredAt)}</td>
                  <td>{r.recordedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {rainOpen && (
        <FormDialog
          title="Record Village Rainfall"
          onClose={() => setRainOpen(false)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              saveRain.mutate();
            }}
          >
            <FormField label="Village">
              <select
                required
                value={villageId}
                onChange={(e) => setVillageId(e.target.value)}
              >
                <option value="">Select village…</option>
                {d.villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Measured at (IST)">
              <input
                required
                type="datetime-local"
                value={measuredAt}
                onChange={(e) => setMeasuredAt(e.target.value)}
              />
            </FormField>
            <FormField label="Rainfall (mm)">
              <input
                required
                type="number"
                min={0}
                max={5000}
                step="0.1"
                value={mm}
                onChange={(e) => setMm(e.target.value)}
              />
            </FormField>
            {saveRain.error && (
              <p role="alert" className="text-danger">
                {saveRain.error.message}
              </p>
            )}
            <Button disabled={saveRain.isPending}>
              Save & evaluate impact
            </Button>
          </form>
        </FormDialog>
      )}

      {ruleOpen && (
        <FormDialog
          title="Configure Crop Rainfall Threshold"
          onClose={() => setRuleOpen(false)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              saveRule.mutate();
            }}
          >
            <FormField label="Crop">
              <select
                required
                value={cropId}
                onChange={(e) => setCropId(e.target.value)}
              >
                <option value="">Select crop…</option>
                {d.crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Threshold (mm)">
              <input
                required
                type="number"
                min={1}
                max={5000}
                value={thresholdMm}
                onChange={(e) => setThresholdMm(e.target.value)}
              />
            </FormField>
            <FormField label="Rolling window (days)">
              <input
                required
                type="number"
                min={1}
                max={30}
                value={windowDays}
                onChange={(e) => setWindowDays(e.target.value)}
              />
            </FormField>
            {saveRule.error && (
              <p role="alert" className="text-danger">
                {saveRule.error.message}
              </p>
            )}
            <Button disabled={saveRule.isPending}>Save rule</Button>
          </form>
        </FormDialog>
      )}
    </div>
  );
}
