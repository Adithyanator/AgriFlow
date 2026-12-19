import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { DataTable, Pagination } from "@/components/shared/DataTable";
import { PageHeader, StatCard } from "@/components/shared/display";
import { FormDialog, DetailDrawer } from "@/components/shared/dialogs";
import {
  ErrorState,
  LoadingSkeleton,
  EmptyState,
} from "@/components/shared/states";
import { SearchInput, FormField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { OperationForm, Choices } from "@/features/farmers/OperationForm";
import type { Row } from "@agriflow/shared";
import type { FeaturePage } from "./types";
import { RequestForm, type IntakeOptions } from "./RequestForm";
type RequestDetail = {
  id: string;
  contactName: string;
  phone: string;
  farmerId: string | null;
  notes: string | null;
  receivedAt: string;
  status: string;
  callbackRequired: boolean;
  booking_enquiry: { id: string } | null;
  enquiryAttachment_enquiry: { id: string }[];
  duplicates: { id: string; contactName: string }[];
};
export function Inbox({ page }: { page: FeaturePage }) {
  const [open, setOpen] = useState(false),
    [selected, setSelected] = useState<string>(),
    [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [source, setSource] = useState(""),
    [number, setPage] = useState(1);
  const result = useQuery({
    queryKey: ["inbox", q, status, source, number],
    queryFn: () =>
      api<Row[]>(
        "requests?" +
          new URLSearchParams({
            q: [q, source].filter(Boolean).join(" "),
            status,
            page: String(number),
            limit: "20",
          }),
      ),
  });
  const counts = useQuery({
    queryKey: ["request-counts"],
    queryFn: () =>
      api<{
        pending: number;
        missed: number;
        callbacks: number;
        converted: number;
      }>("requests/summary"),
  });
  return (
    <div className="stack">
      <PageHeader page={page}>
        <Button onClick={() => setOpen(true)}>New request</Button>
      </PageHeader>
      {counts.data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(counts.data.data).map(([label, value]) => (
            <StatCard key={label} label={label} value={value} />
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <SearchInput
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
        />
        <select
          aria-label="Request status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option>PENDING</option>
          <option>PROCESSED</option>
        </select>
        <select
          aria-label="Request source"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All sources</option>
          <option>CALL</option>
          <option>MISSED_CALL</option>
          <option>WHATSAPP_VOICE</option>
        </select>
      </div>
      {result.isPending ? (
        <LoadingSkeleton />
      ) : result.error ? (
        <ErrorState error={result.error} retry={() => void result.refetch()} />
      ) : result.data.data.length ? (
        <>
          <DataTable
            columns={[
              "Contact",
              "Phone",
              "Source",
              "Received",
              "Callback",
              "Status",
            ]}
            rows={result.data.data}
            onSelect={(r) => setSelected(r.id)}
          />
          <Pagination
            page={number}
            limit={20}
            total={result.data.meta.total ?? 0}
            onChange={setPage}
          />
        </>
      ) : (
        <EmptyState />
      )}
      {open && (
        <FormDialog title="Capture enquiry" onClose={() => setOpen(false)}>
          <RequestForm onClose={() => setOpen(false)} />
        </FormDialog>
      )}
      {selected && (
        <DetailDrawer
          title="Enquiry details"
          onClose={() => setSelected(undefined)}
        >
          <IntakeDetail id={selected} />
        </DetailDrawer>
      )}
    </div>
  );
}
function IntakeDetail({ id }: { id: string }) {
  const [farmer, setFarmer] = useState("");
  const query = useQuery({
    queryKey: ["intake-detail", id],
    queryFn: () => api<RequestDetail>("requests/" + id + "/details"),
  });
  const options = useQuery({
    queryKey: ["intake-options"],
    queryFn: () => api<IntakeOptions>("requests/options"),
  });
  if (query.isPending || options.isPending) return <LoadingSkeleton />;
  if (query.error || options.error)
    return <ErrorState error={(query.error ?? options.error)!} />;
  const r = query.data.data,
    o = options.data.data,
    farmerId = farmer || r.farmerId || "";
  const message =
    "नमस्ते " +
    r.contactName +
    " जी, आपका अनुरोध दर्ज हुआ है। बुकिंग की पुष्टि अलग से की जाएगी।";
  return (
    <div className="stack">
      <h2>{r.contactName}</h2>
      <p>
        {r.phone} · {r.status}
      </p>
      <p>Original request: {new Date(r.receivedAt).toLocaleString("en-IN")}</p>
      {r.duplicates.length > 0 && (
        <p className="text-warning">
          {r.duplicates.length} other pending enquiries have this phone. Review
          before conversion.
        </p>
      )}
      {r.enquiryAttachment_enquiry.map((a) => (
        <audio
          className="w-full"
          key={a.id}
          controls
          src={"/api/v1/requests/" + id + "/attachments/" + a.id}
        />
      ))}
      {r.status === "PENDING" && (
        <>
          <OperationForm
            endpoint={"requests/" + id + "/update"}
            transform={(v) => ({
              ...v,
              farmerId: v.farmerId || undefined,
              callbackRequired: v.callbackRequired === "true",
            })}
            label="Save follow-up"
          >
            <Choices
              name="farmerId"
              label="Linked farmer"
              choices={o.farmers}
              value={farmerId}
              onChange={setFarmer}
              optional
            />
            <FormField label="Follow-up notes">
              <textarea
                name="notes"
                defaultValue={r.notes ?? ""}
                maxLength={1000}
              />
            </FormField>
            <FormField label="Callback required">
              <select
                name="callbackRequired"
                defaultValue={String(r.callbackRequired)}
              >
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            </FormField>
          </OperationForm>
          <Link
            className="text-primary"
            to={
              "/farmers/new?name=" +
              encodeURIComponent(r.contactName) +
              "&phone=" +
              encodeURIComponent(r.phone)
            }
          >
            Register this farmer (enquiry stays saved)
          </Link>
          <Link className="text-primary" to={"/fields?farmerId=" + farmerId}>
            Register or reuse a field
          </Link>
          <h3>Convert to booking request</h3>
          {o.conversionAvailable ? (
            <OperationForm
              endpoint={"requests/" + id + "/convert"}
              label="Create booking request"
              transform={(v) => ({
                ...v,
                requestedDate: new Date(v.requestedDate).toISOString(),
              })}
            >
              <input type="hidden" name="farmerId" value={farmerId} />
              <Choices
                name="fieldId"
                label="Field"
                choices={o.fields.filter((f) => f.farmerId === farmerId)}
              />
              <Choices name="serviceId" label="Service" choices={o.services} />
              <FormField label="Preferred service time">
                <input name="requestedDate" type="datetime-local" required />
              </FormField>
              <FormField label="Estimated acres">
                <input name="estimatedArea" required inputMode="decimal" />
              </FormField>
              <FormField label="Estimated hours">
                <input name="estimatedDuration" required inputMode="decimal" />
              </FormField>
            </OperationForm>
          ) : (
            <p className="muted">
              Booking intake is awaiting Member 1 integration. The original
              request time remains saved.
            </p>
          )}
        </>
      )}
      {r.booking_enquiry && (
        <Link className="text-primary" to={"/bookings/" + r.booking_enquiry.id}>
          View linked booking
        </Link>
      )}
      <section className="border-t pt-3 stack">
        <h3>Hindi acknowledgement</h3>
        <p lang="hi">{message}</p>
        <Button
          variant="outline"
          onClick={() => void navigator.clipboard.writeText(message)}
        >
          Copy message
        </Button>
        <a
          className="text-primary"
          href={"https://wa.me/?text=" + encodeURIComponent(message)}
          target="_blank"
          rel="noreferrer"
        >
          Open WhatsApp share
        </a>
        <p className="muted">
          Generated for manual sharing. Delivery is not tracked.
        </p>
      </section>
    </div>
  );
}
