import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Row } from "@agriflow/shared";
import type { PageSpec } from "@/config/pages";
import { api } from "@/lib/api";
import { Phone } from "lucide-react";
import { FormField, PhotoCapture } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { StatusBadge, ActivityTimeline } from "@/components/shared/display";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { useAccount } from "@/features/auth/hooks";
import { OperationForm } from "@/features/farmers/OperationForm";
import { FuelForm } from "@/features/fuel/FuelForm";
type Proof = {
  id: string;
  status: string;
  farmerId: string;
  farmer: string;
  farmerPhone?: string;
  field: string;
  village: string;
  equipmentId: string;
  equipment: string;
  attachment?: string;
  service: string;
  rate: string | null;
  rateUnit: string;
  scheduledStart: string;
  estimatedArea: string;
  startMeter: string | null;
  endMeter: string | null;
  actualArea: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  downtime: {
    id: string;
    reason: string;
    startedAt: string;
    endedAt: string | null;
    engineRunning: boolean;
    approvedEngineHours: string;
    approvedAt: string | null;
  }[];
  photos: { id: string; url: string }[];
  fuel: { id: string; liters: string; cost: string }[];
  confirmation: {
    status: string;
    method: string;
    acknowledgement: string;
    disputeReason?: string;
  } | null;
  timeline: { title: string; time: string }[];
  totals: {
    meteredHours: string;
    billableHours: string;
    nonBillableHours: string;
    estimatedCharge: string;
  } | null;
  integration: { finance: boolean; bookingCompletion: boolean };
};
export function JobActions({ page, rows }: { page: PageSpec; rows: Row[] }) {
  return page.path.endsWith("/:id") && rows[0] ? (
    <FieldProof id={rows[0].id} />
  ) : null;
}
function FieldProof({ id }: { id: string }) {
  const account = useAccount(),
    cache = useQueryClient();
  const [fuel, setFuel] = useState(false),
    [dispute, setDispute] = useState(false);
  const result = useQuery({
    queryKey: ["field-proof", id],
    queryFn: () => api<Proof>("jobs/" + id + "/proof"),
  });
  const command = useMutation({
    mutationFn: ({ action, body }: { action: string; body: unknown }) =>
      api("jobs/" + id + "/" + action, body),
    onSuccess: () => {
      void cache.invalidateQueries();
      toast.success("Job updated");
    },
  });
  const photo = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("photo", file);
      return api("jobs/" + id + "/photos", body);
    },
    onSuccess: () => {
      void cache.invalidateQueries();
      toast.success("Field photo saved");
    },
  });
  if (result.isPending) return <LoadingSkeleton />;
  if (result.error)
    return (
      <ErrorState error={result.error} retry={() => void result.refetch()} />
    );
  const job = result.data.data,
    writable = ["OWNER", "OPERATOR"].includes(account.role),
    active = ["ASSIGNED", "IN_PROGRESS", "PAUSED"].includes(job.status);
  const endpoint = (action: string) => "jobs/" + id + "/" + action;
  return (
    <div className="stack min-w-0">
      <section className="panel overflow-hidden">
        <div className="bg-primary text-white p-5">
          <div className="flex justify-between items-center gap-3 flex-wrap">
            <div>
              <p className="text-sm">
                Work evidence and farmer acknowledgement
              </p>
              <h2 className="text-2xl">FieldProof</h2>
            </div>
            <StatusBadge status={job.status} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p>
              {job.farmer} · {job.field} · {job.village}
            </p>
            {job.farmerPhone && (
              <a
                href={"tel:" + job.farmerPhone}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-sm font-semibold text-white transition-colors"
              >
                <Phone size={15} />
                Call {job.farmerPhone}
              </a>
            )}
          </div>
        </div>
        <div className="p-5 grid sm:grid-cols-2 gap-4">
          <div>
            <p className="muted">Service and equipment</p>
            <strong>{job.service}</strong>
            <p>
              {job.equipment}
              {job.attachment ? " + " + job.attachment : ""}
            </p>
          </div>
          <div>
            <p className="muted">Agreed rate</p>
            <strong>
              {job.rate
                ? "₹" + job.rate + " / " + job.rateUnit.toLowerCase()
                : "Awaiting booking rate"}
            </strong>
            <p>{job.estimatedArea} estimated acres</p>
          </div>
          <div>
            <p className="muted">Meter readings</p>
            <strong>
              {job.startMeter ?? "—"} → {job.endMeter ?? "—"} hours
            </strong>
          </div>
          <div>
            <p className="muted">Actual coverage</p>
            <strong>{job.actualArea ?? "—"} acres</strong>
          </div>
        </div>
        {job.totals && (
          <div className="p-5 border-t grid grid-cols-2 gap-4">
            <p>
              Metered hours{" "}
              <strong className="block">{job.totals.meteredHours}</strong>
            </p>
            <p>
              Approved engine downtime{" "}
              <strong className="block">{job.totals.nonBillableHours}</strong>
            </p>
            <p>
              Billable hours{" "}
              <strong className="block">{job.totals.billableHours}</strong>
            </p>
            <p>
              Estimated rental charge{" "}
              <strong className="block text-xl text-primary">
                ₹{Number(job.totals.estimatedCharge).toLocaleString("en-IN")}
              </strong>
            </p>
            <p className="muted col-span-2">
              Operational estimate for review. Finance issues the authoritative
              invoice.
            </p>
          </div>
        )}
      </section>
      {writable && active && (
        <section className="panel p-5 stack">
          <h2>Field execution</h2>
          {job.status === "ASSIGNED" && (
            <OperationForm
              endpoint={endpoint("start")}
              label="Start assigned job"
            >
              <FormField label="Starting hour meter">
                <input
                  name="startMeter"
                  required
                  inputMode="decimal"
                  pattern="[0-9]+(\.[0-9]{1,4})?"
                />
              </FormField>
            </OperationForm>
          )}
          {job.status === "IN_PROGRESS" && (
            <>
              <OperationForm
                endpoint={endpoint("pause")}
                label="Pause job"
                transform={(v) => ({
                  ...v,
                  engineRunning: v.engineRunning === "true",
                })}
              >
                <FormField label="Reason">
                  <select name="reason">
                    <option value="SOIL">Machine stuck in soil</option>
                    <option value="RAIN">Rain interruption</option>
                    <option value="BREAKDOWN">Mechanical breakdown</option>
                    <option value="FARMER_DELAY">Farmer-related delay</option>
                    <option value="OTHER">Other</option>
                  </select>
                </FormField>
                <FormField label="Engine during this pause">
                  <select name="engineRunning">
                    <option value="false">Engine switched off</option>
                    <option value="true">Engine remains running</option>
                  </select>
                </FormField>
                <FormField label="Notes">
                  <textarea name="notes" maxLength={500} />
                </FormField>
              </OperationForm>
              <p className="muted">
                Pausing for a breakdown records downtime. Maintenance reporting
                is a separate integration.
              </p>
            </>
          )}
          {job.status === "PAUSED" && (
            <Button
              disabled={command.isPending}
              onClick={() => command.mutate({ action: "resume", body: {} })}
            >
              Resume job
            </Button>
          )}
          <Button variant="outline" onClick={() => setFuel((v) => !v)}>
            Record diesel fill
          </Button>
          {fuel && (
            <FuelForm
              jobId={id}
              equipmentId={job.equipmentId}
              onClose={() => setFuel(false)}
            />
          )}
          <FormField label="Finished field photo · JPEG/PNG, up to 5 MiB">
            {photo.isPending ? (
              <p>Uploading…</p>
            ) : (
              <PhotoCapture
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) photo.mutate(file);
                }}
              />
            )}
          </FormField>
          {photo.error && <p role="alert">{photo.error.message}</p>}
          {job.status === "IN_PROGRESS" && (
            <OperationForm
              endpoint={endpoint("finish")}
              label="Finish work and review"
            >
              <FormField label="Ending hour meter">
                <input name="endMeter" required inputMode="decimal" />
              </FormField>
              <FormField label="Actual acres covered">
                <input name="actualArea" required inputMode="decimal" />
              </FormField>
            </OperationForm>
          )}
        </section>
      )}
      <section className="panel p-5 stack">
        <h2>Downtime and adjustments</h2>
        {!job.downtime.length && <p className="muted">No downtime recorded.</p>}
        {job.downtime.map((stop) => (
          <article key={stop.id} className="border-b pb-4 stack">
            <p>
              <strong>{stop.reason}</strong> ·{" "}
              {stop.engineRunning ? "Engine running" : "Engine off"}
            </p>
            <p>
              {new Date(stop.startedAt).toLocaleString("en-IN")} →{" "}
              {stop.endedAt
                ? new Date(stop.endedAt).toLocaleString("en-IN")
                : "Open"}
            </p>
            <p>
              Approved non-billable engine hours: {stop.approvedEngineHours}
            </p>
            {account.role === "OWNER" &&
              stop.endedAt &&
              stop.engineRunning &&
              !job.confirmation &&
              job.status !== "COMPLETED" && (
                <OperationForm
                  endpoint={endpoint("approve-downtime")}
                  label="Approve adjustment"
                >
                  <input type="hidden" name="downtimeId" value={stop.id} />
                  <FormField label="Approved engine hours">
                    <input name="engineHours" required inputMode="decimal" />
                  </FormField>
                  <FormField label="Approval reason">
                    <input name="reason" required minLength={5} />
                  </FormField>
                </OperationForm>
              )}
          </article>
        ))}
      </section>
      {job.photos.length > 0 && (
        <section className="panel p-5 stack">
          <h2>Field photographs</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {job.photos.map((p) => (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer">
                <img
                  src={p.url}
                  alt="Recorded field work"
                  className="rounded-lg w-full max-h-80 object-contain"
                />
              </a>
            ))}
          </div>
        </section>
      )}
      <section className="panel p-5 stack">
        <h2>Farmer review</h2>
        <p lang="hi">
          कृपया खेत, मीटर रीडिंग, वास्तविक क्षेत्रफल और अनुमानित किराये की जाँच करें।
        </p>
        {job.confirmation && (
          <p>
            <strong>{job.confirmation.status}</strong> ·{" "}
            {job.confirmation.acknowledgement || job.confirmation.disputeReason}
          </p>
        )}
        {writable &&
          job.status === "AWAITING_CONFIRMATION" &&
          job.confirmation?.status !== "CONFIRMED" &&
          job.confirmation?.status !== "DISPUTED" && (
            <OperationForm
              endpoint={endpoint("confirm")}
              label="Farmer acknowledges work"
            >
              <input type="hidden" name="farmerId" value={job.farmerId} />
              <FormField label="Farmer acknowledgement (name and agreement)">
                <textarea
                  name="acknowledgement"
                  required
                  minLength={5}
                  maxLength={500}
                  placeholder="I have reviewed the field work and usage shown above."
                />
              </FormField>
            </OperationForm>
          )}
        {writable && job.status === "AWAITING_CONFIRMATION" && (
          <>
            <Button variant="outline" onClick={() => setDispute((v) => !v)}>
              Record disagreement
            </Button>
            {dispute && (
              <OperationForm
                endpoint={endpoint("dispute")}
                label="Record dispute"
                onSaved={() => setDispute(false)}
              >
                <FormField label="Dispute reason">
                  <textarea name="reason" required minLength={5} />
                </FormField>
              </OperationForm>
            )}
          </>
        )}
        {account.role === "OWNER" &&
          job.confirmation?.status === "DISPUTED" && (
            <OperationForm
              endpoint={endpoint("resolve")}
              label="Resolve for fresh farmer review"
            >
              <FormField label="Resolution and agreed action">
                <textarea name="reason" required minLength={5} />
              </FormField>
            </OperationForm>
          )}
        {writable && job.status === "AWAITING_CONFIRMATION" && (
          <div className="stack border-t pt-4">
            <Button
              disabled={
                command.isPending ||
                job.confirmation?.status !== "CONFIRMED" ||
                !job.integration.finance ||
                !job.integration.bookingCompletion
              }
              onClick={() => command.mutate({ action: "complete", body: {} })}
            >
              Complete verified job
            </Button>
            {(!job.integration.finance ||
              !job.integration.bookingCompletion) && (
              <p className="muted">
                Final completion is pending booking and finance integration.
                Your field evidence remains saved.
              </p>
            )}
          </div>
        )}
      </section>
      {job.fuel.length > 0 && (
        <section className="panel p-5 stack">
          <h2>Diesel fills</h2>
          {job.fuel.map((f) => (
            <p key={f.id}>
              {f.liters} litres · ₹{f.cost}
            </p>
          ))}
          <p className="muted">
            Fills are recorded expenses; they do not establish fuel consumed by
            this job.
          </p>
        </section>
      )}
      <section className="panel p-5 stack">
        <h2>Activity timeline</h2>
        <ActivityTimeline events={job.timeline} />
      </section>
      {command.error && (
        <p role="alert" className="text-danger">
          {command.error.message}
        </p>
      )}
    </div>
  );
}
