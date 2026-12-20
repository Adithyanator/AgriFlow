import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { ResourcePage } from "@/components/shared/ResourcePage";
import { PageHeader, StatusBadge } from "@/components/shared/display";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/states";
import type { FeaturePage } from "./types";
import { useRecords } from "./hooks";
import { options } from "./components";

type CatalogData = {
  deposit: string;
  availableTools: {
    id: string;
    code: string;
    name: string;
    serviceName: string;
    dailyRate: string | null;
  }[];
  availableEquipment: {
    id: string;
    name: string;
    registration: string;
    typeName: string;
    isAttachment: boolean;
    rate: { amount: string; unit: string } | null;
  }[];
  myRentals: {
    id: string;
    toolCode: string;
    toolName: string;
    status: string;
    checkedOutAt: string;
    dueAt: string;
    returnedAt: string | null;
    dailyRate: string;
    lateDailyRate: string;
    deposit: string | null;
    depositStatus: string | null;
    refund: string | null;
    damage: { amount: string; reason: string }[];
    conditions: { stage: string; condition: string }[];
    invoice: { id: string; number: string; status: string } | null;
  }[];
};

function FarmerRentalsView({ page }: { page: FeaturePage }) {
  const query = useQuery({
    queryKey: ["farmer-rentals-catalog"],
    queryFn: () => api<CatalogData>("farmer-portal/rentals"),
  });
  const data = query.data?.data;
  return (
    <div className="stack gap-5">
      <PageHeader page={page} />
      {query.isPending ? (
        <LoadingSkeleton />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : data ? (
        <>
          <section className="passbook-sheet p-4 sm:p-5 stack gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>Available tools at rental shop</h2>
              <span className="text-xs font-semibold text-accent">
                Standard refundable deposit: ₹{data.deposit}
              </span>
            </div>
            {!data.availableTools.length ? (
              <EmptyState
                title="No tools available right now"
                description="Check back later or ask the rental office."
              />
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.availableTools.map((t) => (
                  <article
                    key={t.id}
                    className="panel p-4 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong>{t.name}</strong>
                        <p className="text-xs text-secondary">
                          {t.code} · {t.serviceName}
                        </p>
                      </div>
                      <StatusBadge status="AVAILABLE" />
                    </div>
                    <p className="text-sm font-semibold text-primary tabular-nums">
                      {t.dailyRate ? `₹${t.dailyRate} / day` : "Standard rate"}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="panel p-4 sm:p-5 stack gap-3">
            <h2>Available machines &amp; implements</h2>
            {!data.availableEquipment.length ? (
              <EmptyState
                title="No equipment currently idle"
                description="You can still submit a booking request from My Bookings."
              />
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.availableEquipment.map((e) => (
                  <article
                    key={e.id}
                    className="rounded-lg border bg-background p-3.5 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong>{e.name}</strong>
                        <p className="text-xs text-secondary">
                          {e.typeName} · {e.isAttachment ? "Attachment" : "Machine"}
                        </p>
                      </div>
                      <StatusBadge status="AVAILABLE" />
                    </div>
                    <p className="text-sm font-semibold text-primary tabular-nums">
                      {e.rate
                        ? `₹${e.rate.amount} / ${e.rate.unit.toLowerCase()}`
                        : "Rate set at booking"}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="panel p-4 sm:p-5 stack gap-3">
            <h2>My tool rental details</h2>
            {!data.myRentals.length ? (
              <EmptyState
                title="No tool rentals yet"
                description="Tools checked out to your account will appear here with deposit and return details."
              />
            ) : (
              <div className="grid gap-3">
                {data.myRentals.map((r) => (
                  <article
                    key={r.id}
                    className="rounded-xl border bg-background p-4 stack gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="text-base">
                          {r.toolCode} · {r.toolName}
                        </strong>
                        <p className="text-xs text-secondary">
                          Checked out{" "}
                          {new Date(r.checkedOutAt).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          })}{" "}
                          · Due{" "}
                          {new Date(r.dueAt).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          })}
                        </p>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm tabular-nums">
                      <div>
                        <span className="muted block">Daily rate</span>
                        <strong>₹{r.dailyRate}</strong>
                      </div>
                      <div>
                        <span className="muted block">Late fee / day</span>
                        <strong>₹{r.lateDailyRate}</strong>
                      </div>
                      <div>
                        <span className="muted block">Deposit</span>
                        <strong>
                          {r.deposit ? `₹${r.deposit}` : "—"}
                          {r.depositStatus ? ` (${r.depositStatus})` : ""}
                        </strong>
                      </div>
                      <div>
                        <span className="muted block">Refund</span>
                        <strong>{r.refund ? `₹${r.refund}` : "—"}</strong>
                      </div>
                    </div>
                    {r.conditions.length > 0 && (
                      <p className="text-xs text-secondary">
                        Conditions:{" "}
                        {r.conditions
                          .map((c) => `${c.stage}: ${c.condition}`)
                          .join(" · ")}
                      </p>
                    )}
                    {r.damage.length > 0 && (
                      <p className="text-xs text-danger font-medium">
                        Damage:{" "}
                        {r.damage
                          .map((d) => `₹${d.amount} (${d.reason})`)
                          .join(" · ")}
                      </p>
                    )}
                    {r.invoice && (
                      <p className="text-xs font-medium text-primary">
                        Invoice {r.invoice.number} · {r.invoice.status}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

const hindiTitles: Record<string, string> = {
  "/farmer": "मेरा खाता · Account & Harvest Credit",
  "/farmer/bookings": "मेरी बुकिंग · Service Requests",
  "/farmer/rentals": "औज़ार और किराया · Tools & Rentals",
  "/farmer/fields": "मेरे खेत · Registered Fields",
  "/farmer/invoices": "मेरे बिल · Bills & Due Dates",
  "/farmer/payments": "मेरा भुगतान · Payment Receipts",
};

export function Page({ page }: { page: FeaturePage }) {
  const hint = hindiTitles[page.path];
  return (
    <div className="stack">
      {hint && (
        <div className="passbook-sheet px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-deep">{hint}</span>
          <span className="text-xs font-medium text-accent">
            Dharti Agri Rentals · Indore
          </span>
        </div>
      )}
      {page.path === "/farmer/rentals" ? (
        <FarmerRentalsView page={page} />
      ) : (
        <ResourcePage page={page} useRecords={useRecords} options={options} />
      )}
    </div>
  );
}
