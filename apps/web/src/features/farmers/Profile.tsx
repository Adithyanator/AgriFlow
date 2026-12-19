import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  LoadingSkeleton,
  ErrorState,
  EmptyState,
} from "@/components/shared/states";
import { ActivityTimeline, StatusBadge } from "@/components/shared/display";
import { FormDialog } from "@/components/shared/dialogs";
import { FarmerForm } from "./FarmerForm";
import { useAccount } from "@/features/auth/hooks";
type ProfileData = {
  id: string;
  name: string;
  phone: string;
  villageId: string;
  village: { name: string; district: { name: string } };
  farmerGroupMember_farmer: { group: { name: string } }[];
  field_farmer: {
    id: string;
    name: string;
    area: string;
    unit: string;
    crop: { name: string };
    booking_field: {
      id: string;
      status: string;
      service: { name: string };
      resourceAllocation_booking: {
        job_allocation: { id: string; status: string } | null;
      }[];
    }[];
  }[];
  enquiry_farmer: {
    id: string;
    source: string;
    receivedAt: string;
    status: string;
  }[];
  activity: { id: string; action: string; createdAt: string }[];
};
export function Profile({ id }: { id: string }) {
  const [tab, setTab] = useState("Overview"),
    [edit, setEdit] = useState(false);
  const actor = useAccount();
  const result = useQuery({
    queryKey: ["farmer-profile", id],
    queryFn: () => api<ProfileData>("farmers/" + id + "/profile"),
  });
  if (result.isPending) return <LoadingSkeleton />;
  if (result.error)
    return (
      <ErrorState error={result.error} retry={() => void result.refetch()} />
    );
  const f = result.data.data;
  return (
    <div className="stack">
      <section className="panel p-5">
        <div className="flex gap-3 justify-between flex-wrap">
          <div>
            <h2>{f.name}</h2>
            <p>
              {f.phone} · {f.village.name}, {f.village.district.name}
            </p>
          </div>
          <Button onClick={() => setEdit(true)}>Edit farmer</Button>
          <Button asChild variant="outline">
            <Link to={"/requests?farmerId=" + f.id}>Create request</Link>
          </Button>
        </div>
      </section>
      <nav
        aria-label="Farmer profile sections"
        className="flex flex-wrap gap-2"
      >
        {[
          "Overview",
          "Fields",
          "Requests and bookings",
          "Completed jobs",
          "Finance",
          "Activity history",
        ].map((t) => (
          <Button
            key={t}
            variant={tab === t ? "default" : "outline"}
            onClick={() => setTab(t)}
          >
            {t}
          </Button>
        ))}
      </nav>
      <section className="panel p-5 stack">
        {tab === "Overview" && (
          <>
            <h2>Saved farmer details</h2>
            <p>
              {f.field_farmer.length} fields · {f.enquiry_farmer.length} recent
              requests
            </p>
            <p>
              Groups:{" "}
              {f.farmerGroupMember_farmer.map((m) => m.group.name).join(", ") ||
                "No memberships"}
            </p>
          </>
        )}
        {tab === "Fields" && (
          <>
            {f.field_farmer.map((field) => (
              <article className="border-b py-3" key={field.id}>
                <h3>{field.name}</h3>
                <p>
                  {field.area} {field.unit} · {field.crop.name}
                </p>
              </article>
            ))}
            <Button asChild>
              <Link to={"/fields?farmerId=" + f.id}>Manage fields</Link>
            </Button>
          </>
        )}
        {tab === "Requests and bookings" && (
          <>
            {f.enquiry_farmer.map((r) => (
              <p key={r.id}>
                {r.source} · {new Date(r.receivedAt).toLocaleString("en-IN")} ·{" "}
                {r.status}
              </p>
            ))}
            {f.field_farmer.flatMap((field) =>
              field.booking_field.map((b) => (
                <p key={b.id}>
                  <Link className="text-primary" to={"/bookings/" + b.id}>
                    {b.service.name} · {field.name}
                  </Link>{" "}
                  <StatusBadge status={b.status} />
                </p>
              )),
            )}
          </>
        )}
        {tab === "Completed jobs" && (
          <>
            {f.field_farmer.flatMap((field) =>
              field.booking_field.flatMap((b) =>
                b.resourceAllocation_booking
                  .filter((a) => a.job_allocation?.status === "COMPLETED")
                  .map((a) => (
                    <Link
                      className="text-primary"
                      key={a.job_allocation!.id}
                      to={"/jobs/" + a.job_allocation!.id}
                    >
                      {b.service.name} · {field.name} · FieldProof
                    </Link>
                  )),
              ),
            )}
          </>
        )}
        {tab === "Finance" && (
          <>
            <p>Authoritative invoices and balances are managed by Finance.</p>
            {actor.role === "OWNER" ? (
              <Button asChild>
                <Link to="/finance/invoices">Open finance</Link>
              </Button>
            ) : (
              <p className="muted">
                Your dispatcher role does not have finance access.
              </p>
            )}
          </>
        )}
        {tab === "Activity history" &&
          (f.activity.length ? (
            <ActivityTimeline
              events={f.activity.map((a) => ({
                title: a.action,
                time: a.createdAt,
              }))}
            />
          ) : (
            <EmptyState title="No recorded activity" />
          ))}
      </section>
      {edit && (
        <FormDialog title="Edit farmer" onClose={() => setEdit(false)}>
          <FarmerForm farmer={f} onSaved={() => setEdit(false)} />
        </FormDialog>
      )}
    </div>
  );
}
