import { useState } from "react";
import { Link } from "react-router-dom";
import { Archive, ArrowLeft, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms";
import { FormDialog } from "@/components/shared/dialogs";
import { PageHeader, StatusBadge } from "@/components/shared/display";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { PermissionGuard } from "@/components/navigation/guards";
import { useAccount } from "@/features/auth/hooks";
import { useEquipment, useFleetMutation, useCatalog } from "./hooks";
import { retireEquipment, updateStatus } from "./api";
import { AvailabilityCheck } from "./AvailabilityCheck";
import { EquipmentForm } from "./EquipmentForm";
import { Price, ServiceIndicator } from "./components";
import type { Equipment, FeaturePage } from "./types";

type DialogProps = { asset: Equipment; close: () => void };
function StatusDialog({
  asset,
  close,
  retire,
}: DialogProps & { retire: boolean }) {
  const restoring = !retire && asset.status !== "AVAILABLE";
  const [verified, setVerified] = useState(false);
  const [offlineStatus, setOfflineStatus] = useState<
    "MAINTENANCE" | "BREAKDOWN"
  >("MAINTENANCE");
  const title = retire
    ? "Deactivate " + asset.code + "?"
    : restoring
      ? "Return " + asset.code + " to service?"
      : "Take " + asset.code + " offline";
  const submitLabel = retire
    ? "Confirm deactivation"
    : restoring
      ? "Return to service"
      : "Take offline";
  const [reason, setReason] = useState("");
  const mutation = useFleetMutation(
    () =>
      retire
        ? retireEquipment(asset.id, asset.updatedAt, reason.trim())
        : updateStatus(asset.id, {
            updatedAt: asset.updatedAt,
            verified,
            reason: reason.trim(),
            status: restoring ? "AVAILABLE" : offlineStatus,
          }),
    retire ? "Equipment retired" : "Equipment status updated",
    close,
  );
  return (
    <FormDialog title={title} onClose={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            reason.trim().length >= 3 &&
            (!restoring || verified) &&
            !mutation.isPending
          )
            mutation.mutate();
        }}
      >
        {retire ? (
          <p>
            {asset.name} will be retired permanently. Its history will be
            retained and new assignments will be blocked.
          </p>
        ) : restoring ? (
          <label className="flex gap-2 items-start">
            <input
              type="checkbox"
              required
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
            />
            I have verified that {asset.name} is ready for service.
          </label>
        ) : (
          <>
            <p>This blocks new assignments. Record any repairs separately.</p>
            <FormField label="Operational status">
              <select
                value={offlineStatus}
                onChange={(e) =>
                  setOfflineStatus(
                    e.target.value === "BREAKDOWN"
                      ? "BREAKDOWN"
                      : "MAINTENANCE",
                  )
                }
              >
                <option value="MAINTENANCE">Maintenance</option>
                <option value="BREAKDOWN">Breakdown</option>
              </select>
            </FormField>
          </>
        )}
        <FormField
          label={retire ? "Retirement reason" : "Reason for status change"}
        >
          <textarea
            required
            minLength={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
        {mutation.error && (
          <p role="alert" className="text-danger">
            {mutation.error.message}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            variant={retire ? "destructive" : "default"}
            disabled={
              reason.trim().length < 3 ||
              (restoring && !verified) ||
              mutation.isPending
            }
          >
            {mutation.isPending ? "Saving…" : submitLabel}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function EditDialog({ asset, close }: DialogProps) {
  const catalog = useCatalog();
  if (catalog.error)
    return (
      <ErrorState error={catalog.error} retry={() => void catalog.refetch()} />
    );
  return catalog.data ? (
    <EquipmentForm
      close={close}
      saved={close}
      asset={asset}
      catalog={catalog.data.data}
    />
  ) : (
    <LoadingSkeleton />
  );
}
function hours(value: string | null) {
  return value === null ? "—" : value + " h";
}
export function EquipmentDetails({
  id,
  page,
}: {
  id: string;
  page: FeaturePage;
}) {
  const query = useEquipment(id);
  const account = useAccount();
  // Keep the version the owner actually opened, even on background refetch.
  const [dialog, setDialog] = useState<{
    action: "edit" | "retire" | "status";
    asset: Equipment;
  } | null>(null);
  const close = () => setDialog(null);
  if (query.error)
    return (
      <ErrorState error={query.error} retry={() => void query.refetch()} />
    );
  if (!query.data) return <LoadingSkeleton />;
  const asset = query.data.data;
  const m = asset.maintenance;
  return (
    <div className="stack gap-5 [overflow-wrap:anywhere]">
      <Link
        className="flex items-center text-primary gap-1.5 font-semibold"
        to="/fleet"
      >
        <ArrowLeft size={16} />
        Fleet
      </Link>
      <PageHeader
        page={{
          ...page,
          title: asset.name,
          description: [
            asset.code,
            asset.typeName,
            asset.isAttachment ? "Attachment" : "Powered machine",
          ].join(" · "),
        }}
      >
        {asset.status !== "RETIRED" && (
          <PermissionGuard resource="equipment">
            <div className="flex gap-2 flex-wrap">
              {["AVAILABLE", "MAINTENANCE"].includes(asset.status) && (
                <Button
                  variant="outline"
                  onClick={() => setDialog({ action: "retire", asset })}
                >
                  <Archive />
                  Deactivate
                </Button>
              )}
              <Button onClick={() => setDialog({ action: "edit", asset })}>
                <Pencil />
                Edit equipment
              </Button>
            </div>
          </PermissionGuard>
        )}
      </PageHeader>
      <div className="grid md:grid-cols-2 gap-4">
        <section className="panel p-5 min-w-0">
          <div className="flex justify-between items-center gap-2 flex-wrap">
            <h2>Overview</h2>
            <StatusBadge status={asset.status} />
          </div>
          {["AVAILABLE", "MAINTENANCE", "BREAKDOWN"].includes(asset.status) && (
            <PermissionGuard resource="equipment">
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => setDialog({ action: "status", asset })}
              >
                {asset.status === "AVAILABLE"
                  ? "Take offline"
                  : "Return to service"}
              </Button>
            </PermissionGuard>
          )}
          <dl className="grid grid-cols-2 gap-4 mt-5">
            <div>
              <dt className="muted">Registration</dt>
              <dd className="font-semibold break-words">
                {asset.registration}
              </dd>
            </div>
            {account.role !== "MECHANIC" && (
              <div>
                <dt className="muted">Rental rate</dt>
                <dd className="font-semibold min-w-0">
                  <Price rate={asset.rate} />
                </dd>
                <dd className="text-xs text-secondary">
                  {asset.rateSource === "SERVICE"
                    ? "Service default"
                    : asset.rateSource === "EQUIPMENT"
                      ? "Equipment override"
                      : "No rate set"}
                </dd>
              </div>
            )}
            <div className="col-span-2">
              <dt className="muted">Specifications</dt>
              <dd className="whitespace-pre-line break-words mt-1">
                {asset.specifications || "No specifications recorded."}
              </dd>
            </div>
          </dl>
        </section>
        <section className="panel p-5 min-w-0">
          <div className="flex justify-between gap-2 items-center flex-wrap">
            <h2>Maintenance</h2>
            <ServiceIndicator asset={asset} />
          </div>
          {asset.isAttachment ? (
            <p className="muted mt-4">This attachment has no engine meter.</p>
          ) : (
            <dl className="grid grid-cols-2 gap-4 mt-5">
              {Object.entries({
                "Current meter": asset.engineHours,
                "Service interval": m.intervalHours,
                "Last service": m.lastServiceHours,
                "Since service": m.hoursSinceService,
                "Next service": m.dueHours,
                Remaining: m.remainingHours,
                Overdue: m.overdueHours,
              }).map(([label, value]) => (
                <div key={label}>
                  <dt className="muted">{label}</dt>
                  <dd className="font-semibold tabular-nums">{hours(value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
      {!asset.isAttachment && (
        <PermissionGuard resource="schedule" write={false}>
          <AvailabilityCheck key={asset.updatedAt} asset={asset} />
        </PermissionGuard>
      )}
      <section className="panel p-5 stack">
        <h2>
          {asset.isAttachment
            ? "Compatible machines"
            : "Compatible attachments"}
        </h2>
        {asset.compatible.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {asset.compatible.map((a) => (
              <Link
                className="border rounded-lg px-4 py-3 flex gap-2 items-center justify-between hover:bg-background flex-wrap"
                key={a.id}
                to={"/fleet/" + a.id}
              >
                <div className="min-w-0 break-words">
                  <strong className="text-primary">{a.name}</strong>
                  <div className="text-xs text-secondary">{a.code}</div>
                </div>
                <StatusBadge status={a.status} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">No compatibility links recorded.</p>
        )}
      </section>
      {asset.values["Service history"] &&
        asset.values["Service history"] !== "—" && (
          <section className="panel p-5 stack">
            <h2>Service history</h2>
            <p>{asset.values["Service history"]}</p>
          </section>
        )}
      {dialog && dialog.action !== "edit" && (
        <StatusDialog
          asset={dialog.asset}
          retire={dialog.action === "retire"}
          close={close}
        />
      )}
      {dialog?.action === "edit" && (
        <EditDialog asset={dialog.asset} close={close} />
      )}
    </div>
  );
}
