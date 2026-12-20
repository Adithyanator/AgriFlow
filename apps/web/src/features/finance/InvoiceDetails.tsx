import { api } from "@/lib/api";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Printer, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n";
import { useAccount } from "@/features/auth/hooks";
import { PermissionGuard } from "@/components/navigation/guards";
import { PageHeader } from "@/components/shared/display";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { FormDialog } from "@/components/shared/dialogs";
import { FormField } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { fetchBill, voidBill } from "./api";
import type { BillDetail, FeaturePage } from "./types";
import { BillStatus, billDate, money } from "./invoice-display";
import "./invoice-print.css";

function VoidDialog({ bill, close }: { bill: BillDetail; close: () => void }) {
  const [reason, setReason] = useState("");
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => voidBill(bill.id, reason.trim()),
    onSuccess: async () => {
      await Promise.all(
        ["invoices", "records"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
      toast.success("Invoice voided");
      close();
    },
  });
  return (
    <FormDialog title={"Void " + bill.number + "?"} onClose={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!mutation.isPending && reason.trim().length >= 5)
            mutation.mutate();
        }}
      >
        <p>
          This removes the invoice from outstanding balances. Job charges remain
          on the record and cannot be issued again.
        </p>
        <FormField label="Reason for voiding">
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={5}
            maxLength={300}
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
            variant="destructive"
            disabled={mutation.isPending || reason.trim().length < 5}
          >
            {mutation.isPending ? "Voiding…" : "Confirm void"}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function Lines({ bill }: { bill: BillDetail }) {
  return (
    <table aria-label="Billed work" className="w-full max-md:block">
      <thead className="max-md:sr-only">
        <tr>
          {["Service and equipment", "Quantity", "Rate", "Amount"].map((h) => (
            <th scope="col" key={h} className="first:text-left text-right">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="max-md:block">
        {bill.lines.map((l) => (
          <tr
            key={l.id}
            className="max-md:grid max-md:grid-cols-3 max-md:gap-3 max-md:py-4 max-md:border-b max-md:[&_td]:p-0 max-md:[&_td]:border-0"
          >
            <td className="max-md:col-span-3">
              <strong>{l.description}</strong>
              {l.equipment && (
                <div className="text-secondary mt-1">
                  {l.equipment.name} · {l.equipment.registration}
                </div>
              )}
              {l.jobId && (
                <div className="text-xs text-secondary mt-1">
                  <Link
                    to={"/jobs/" + l.jobId}
                    className="text-primary underline underline-offset-2"
                  >
                    Job {l.jobId}
                  </Link>
                  {l.finishedAt && " · " + billDate(l.finishedAt)}
                </div>
              )}
            </td>
            <td className="md:text-right tabular-nums">
              <span className="md:hidden text-secondary text-xs block">
                Quantity
              </span>
              {l.quantity}{" "}
              {l.unit === "HOUR"
                ? "hr"
                : l.unit === "ACRE"
                  ? "ac"
                  : l.unit?.toLowerCase()}
            </td>
            <td className="text-right tabular-nums">
              <span className="md:hidden text-secondary text-xs block">
                Rate
              </span>
              {money(l.unitPrice)}
            </td>
            <td className="text-right tabular-nums font-semibold">
              <span className="md:hidden text-secondary text-xs block">
                Amount
              </span>
              {money(l.amount)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function InvoicePaper({ bill }: { bill: BillDetail }) {
  return (
    <article className="invoice-paper panel p-5 md:p-8 stack gap-7 [overflow-wrap:anywhere]">
      <div className="flex justify-between flex-wrap gap-5 border-b pb-6">
        <div className="flex gap-3 items-center">
          <img alt="" src="/mark.svg" className="size-11" />
          <div>
            <h2 className="text-xl text-primary">Dharti Agri Rentals</h2>
            <p className="muted">Equipment services · Indore, Madhya Pradesh</p>
          </div>
        </div>
        <div className="md:text-right">
          <div className="text-xs font-semibold tracking-widest text-secondary uppercase">
            Invoice
          </div>
          <h2 className="mb-2 text-lg">{bill.number}</h2>
          <BillStatus bill={bill} />
        </div>
      </div>
      <div className="flex gap-5 justify-between flex-wrap">
        <div>
          <div className="text-secondary mb-1 text-xs uppercase tracking-widest font-semibold">
            Billed to
          </div>
          <strong className="text-lg">{bill.farmer.name}</strong>
          <div>{bill.farmer.village.name}</div>
          <div className="muted">{bill.farmer.phone}</div>
        </div>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-2 content-start">
          <dt className="muted">Issued</dt>
          <dd className="text-right">{billDate(bill.issuedAt)}</dd>
          <dt className="muted">Due</dt>
          <dd className="text-right font-semibold">{billDate(bill.dueAt)}</dd>
        </dl>
      </div>
      {bill.lines.length ? (
        <Lines bill={bill} />
      ) : (
        <p className="muted">No invoice lines recorded.</p>
      )}
      <dl className="invoice-totals w-full max-w-sm ml-auto grid gap-3">
        {Object.entries({
          ...(bill.rounding !== "0.00"
            ? { "Line rounding": bill.rounding }
            : {}),
          Subtotal: bill.subtotal,
          ["Tax (" + bill.taxPercent + "%)"]: bill.tax,
          "Grand total": bill.total,
          Collected: bill.collected,
        }).map(([label, value]) => (
          <div
            key={label}
            className={
              "flex justify-between gap-4 " +
              (label === "Grand total" ? "border-t pt-3 font-bold" : "")
            }
          >
            <dt>{label}</dt>
            <dd className="tabular-nums">{money(value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 bg-tint text-primary rounded-lg p-4 font-bold text-lg">
          <dt>Outstanding</dt>
          <dd className="tabular-nums">{money(bill.outstanding)}</dd>
        </div>
      </dl>
    </article>
  );
}

export function InvoiceDetails({
  page,
  id,
}: {
  page: FeaturePage;
  id: string;
}) {
  const account = useAccount();
  const cache = useQueryClient();
  const issue = useMutation({
    mutationFn: () => api("invoices/" + id + "/issue", {}),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Invoice issued");
    },
    onError: (e) => toast.error(e.message),
  });
  const [show, setShow] = useState(false);
  const query = useQuery({
    queryKey: ["invoices", account.id, account.role, "detail", id],
    queryFn: () => fetchBill(id),
  });
  const bill = query.data?.data;
  const { t } = useLanguage();
  const upiParams =
    bill &&
    bill.status !== "DRAFT" &&
    bill.status !== "VOID" &&
    bill.outstanding &&
    Number(bill.outstanding) > 0
      ? new URLSearchParams({
          pn: "Dharti Agri Rentals",
          am: bill.outstanding,
          cu: "INR",
          tn: bill.number,
        }).toString()
      : "";
  return (
    <div className="stack gap-5">
      <div className="print:hidden stack gap-4">
        <Link
          className="inline-flex gap-2 items-center font-semibold text-primary"
          to={
            account.role === "FARMER" ? "/farmer/invoices" : "/finance/invoices"
          }
        >
          <ArrowLeft size={16} />
          {account.role === "FARMER" ? "My Bills" : "Invoices"}
        </Link>
        <PageHeader page={page}>
          {bill && !query.error && (
            <div className="flex gap-2 flex-wrap">
              {account.role === "OWNER" && bill.status === "DRAFT" && (
                <Button
                  disabled={issue.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Issue this verified invoice and make it payable?",
                      )
                    )
                      issue.mutate();
                  }}
                >
                  Issue invoice
                </Button>
              )}
              {bill.canVoid && (
                <PermissionGuard resource="invoices">
                  <Button variant="outline" onClick={() => setShow(true)}>
                    Void invoice
                  </Button>
                </PermissionGuard>
              )}
              <Button onClick={() => window.print()}>
                <Printer />
                Print invoice
              </Button>
            </div>
          )}
        </PageHeader>
      </div>
      {query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : bill ? (
        <>
          <InvoicePaper bill={bill} />
          {upiParams && (
            <section className="panel p-4 sm:p-5 print:hidden flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base">
                  Pay {money(bill.outstanding)} via UPI
                </h2>
                <p className="muted">
                  Opens your installed UPI app with {bill.number} and amount
                  pre-filled. Record the external UPI reference in Payments.
                </p>
              </div>
              <Button asChild variant="outline">
                <a href={"upi://pay?" + upiParams}>
                  <Smartphone size={16} />
                  {t("Open in UPI App")}
                </a>
              </Button>
            </section>
          )}
        </>
      ) : (
        <LoadingSkeleton />
      )}
      {show && bill && <VoidDialog bill={bill} close={() => setShow(false)} />}
    </div>
  );
}
