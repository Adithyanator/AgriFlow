import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/forms";
import "./invoice-print.css";
import { CreditActions } from "./CreditActions";
import { useLanguage } from "@/lib/i18n";

type Farmer = { id: string; name: string; village: { name: string } };
type Ledger = {
  farmer: Farmer;
  bills: {
    id: string;
    number: string;
    total: string;
    outstanding: string;
    dueAt: string | null;
    overdue: boolean;
  }[];
  receipts: {
    id: string;
    amount: string;
    method: string;
    reference: string | null;
    paidAt: string;
  }[];
  totals: {
    billed: string;
    collected: string;
    outstanding: string;
    overdue: string;
  };
};
type Receipt = { id: string; amount: string; method: string };
export function Settlement({ payments }: { payments: boolean }) {
  const { t, hint } = useLanguage();
  const [paidAt, setPaidAt] = useState("");
  const [printId, setPrintId] = useState("");
  const [q, setQ] = useState("");
  const [farmerId, setFarmerId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  const [reference, setReference] = useState("");
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [attempt, setAttempt] = useState<{
    fingerprint: string;
    key: string;
  } | null>(null);
  const cache = useQueryClient();
  const farmers = useQuery({
    queryKey: ["finance-farmers", q],
    queryFn: () => api<Farmer[]>("khata/farmers?q=" + encodeURIComponent(q)),
  });
  const statement = useQuery({
    queryKey: ["ledger", farmerId],
    enabled: !!farmerId,
    queryFn: () => api<Ledger>("khata/farmers/" + farmerId),
  });
  const villages = useQuery({
    queryKey: ["khata-villages", q],
    enabled: !payments,
    queryFn: () =>
      api<
        {
          id: string;
          name: string;
          billed: string;
          collected: string;
          outstanding: string;
          overdue: string;
        }[]
      >("khata/villages?q=" + encodeURIComponent(q)),
  });
  const mutation = useMutation({
    mutationFn: async () => {
      const body = {
        farmerId,
        amount,
        method,
        ...(paidAt ? { paidAt: paidAt + ":00+05:30" } : {}),
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        allocations: Object.entries(allocations)
          .filter(([, value]) => value !== "")
          .map(([invoiceId, value]) => ({ invoiceId, amount: value })),
      };
      const fingerprint = JSON.stringify(body);
      const key =
        attempt?.fingerprint === fingerprint
          ? attempt.key
          : crypto.randomUUID();
      setAttempt({ fingerprint, key });
      return api<Receipt>("payments", { ...body, idempotencyKey: key });
    },
    onSuccess: async ({ data }) => {
      setReceipt(data);
      setAllocations({});
      setAmount("");
      setReference("");
      setPaidAt("");
      setAttempt(null);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["ledger"] }),
        cache.invalidateQueries({ queryKey: ["invoices"] }),
        cache.invalidateQueries({ queryKey: ["records"] }),
      ]);
    },
  });
  const data = statement.data?.data;
  const selected = data?.receipts.find((p) => p.id === printId);
  if (selected && data)
    return (
      <article className="panel invoice-paper stack p-6 break-words">
        <h1>Dharti Agri Rentals</h1>
        <h2>Payment receipt</h2>
        <p>{selected.id}</p>
        <strong>
          {data.farmer.name} · {data.farmer.village.name}
        </strong>
        <p>
          {new Date(selected.paidAt).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          })}{" "}
          IST
        </p>
        <h2>
          Received ₹{selected.amount} · {selected.method}
        </h2>
        {selected.reference && <p>Reference {selected.reference}</p>}
        <Button onClick={() => window.print()}>Print receipt</Button>
        <Button variant="outline" onClick={() => setPrintId("")}>
          Back to account
        </Button>
      </article>
    );
  return (
    <div className="stack invoice-paper">
      <h1 title={hint("Digital Khata")}>
        {payments
          ? t("Record cash or UPI receipt")
          : t("Digital Khata")}
      </h1>
      <p>
        UPI records a payment received externally. It does not initiate a bank
        transfer.
      </p>
      <FormField label="Search farmer or village">
        <input
          value={q}
          maxLength={100}
          onChange={(e) => setQ(e.target.value)}
        />
      </FormField>
      {farmers.isPending && <p role="status">Loading farmers…</p>}
      {farmers.error && <p role="alert">{farmers.error.message}</p>}
      {!payments && (
        <section>
          <h2>Village totals</h2>
          {villages.isPending && <p role="status">Loading village totals…</p>}
          {villages.error && <p role="alert">{villages.error.message}</p>}
          {villages.data?.data.length === 0 && (
            <p>No issued invoices match this village search.</p>
          )}
          {villages.data?.data.map((v) => (
            <p key={v.id}>
              {v.name}: billed ₹{v.billed} · collected ₹{v.collected} ·
              outstanding ₹{v.outstanding} · overdue ₹{v.overdue}
            </p>
          ))}
        </section>
      )}
      <FormField label="Farmer">
        <select
          value={farmerId}
          disabled={mutation.isPending}
          onChange={(e) => {
            setFarmerId(e.target.value);
            setAllocations({});
            setReceipt(null);
          }}
        >
          <option value="">Select a farmer</option>
          {farmers.data?.data.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} — {f.village.name}
            </option>
          ))}
        </select>
      </FormField>
      {farmers.data?.data.length === 100 && (
        <p>Showing the first 100 matches. Refine your search.</p>
      )}
      {!!farmerId && statement.isPending && (
        <p role="status">Loading statement…</p>
      )}
      {statement.error && <p role="alert">{statement.error.message}</p>}
      {data && (
        <>
          <section className="passbook-sheet p-5 stack">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-accent/20 pb-3">
              <div>
                <p className="eyebrow text-accent">पासबुक · Farmer Khata</p>
                <h2 className="text-xl mt-0.5">
                  {data.farmer.name} · {data.farmer.village.name}
                </h2>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => window.print()}
              >
                Print statement
              </Button>
            </div>
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {Object.entries(data.totals).map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg bg-white border border-border p-3"
                >
                  <dt className="capitalize text-xs font-semibold uppercase tracking-wider text-secondary">
                    {label}
                  </dt>
                  <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">
                    ₹{value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          {data.bills.length === 0 && (
            <p>No issued invoices for this farmer.</p>
          )}
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!mutation.isPending) mutation.mutate();
            }}
          >
            {data.bills.map((bill) => (
              <div
                className="panel p-4 grid gap-3 md:grid-cols-2 items-center"
                key={bill.id}
              >
                <div className="grid gap-1">
                  <Link
                    className="font-semibold text-primary hover:underline"
                    to={"/finance/invoices/" + bill.id}
                  >
                    {bill.number}
                  </Link>
                  <p className="tabular-nums">
                    Total ₹{bill.total} ·{" "}
                    <strong>Outstanding ₹{bill.outstanding}</strong>
                  </p>
                  <p className="text-xs text-secondary">
                    {bill.dueAt
                      ? "Due " +
                        new Date(bill.dueAt).toLocaleDateString("en-IN")
                      : "No due date"}
                    {bill.overdue ? " · Overdue" : ""}
                  </p>
                </div>
                {payments && bill.outstanding !== "0.00" && (
                  <FormField label={"Allocate to " + bill.number}>
                    <input
                      inputMode="decimal"
                      type="number"
                      min="0.01"
                      max={bill.outstanding}
                      step="0.01"
                      value={allocations[bill.id] ?? ""}
                      onChange={(e) =>
                        setAllocations({
                          ...allocations,
                          [bill.id]: e.target.value,
                        })
                      }
                    />
                  </FormField>
                )}
              </div>
            ))}
            {payments && (
              <>
                <FormField label="Receipt amount (₹)">
                  <input
                    required
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </FormField>
                <FormField label="Method">
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI received externally</option>
                  </select>
                </FormField>
                <FormField label="Payment date and time (IST, defaults to now)">
                  <input
                    type="datetime-local"
                    value={paidAt}
                    onChange={(e) => setPaidAt(e.target.value)}
                  />
                </FormField>
                <FormField label="Payment reference">
                  <input
                    required={method === "UPI"}
                    maxLength={128}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </FormField>
                <p>
                  Allocate the full receipt amount across the invoices above.
                </p>
                {mutation.error && (
                  <p role="alert">
                    {mutation.error.message} Retry an unchanged payment to
                    recover its original receipt.
                  </p>
                )}
                <Button disabled={mutation.isPending}>
                  {mutation.isPending ? "Recording…" : "Record receipt"}
                </Button>
              </>
            )}
          </form>
          {receipt && (
            <p role="status">
              Receipt {receipt.id}: ₹{receipt.amount} received by{" "}
              {receipt.method}.
            </p>
          )}
          <h2>Receipt history</h2>
          {!payments &&
            data.bills
              .filter((b) => b.outstanding !== "0.00")
              .map((b) => (
                <section key={b.id}>
                  <h3>{b.number}</h3>
                  <CreditActions invoiceId={b.id} />
                </section>
              ))}
          {data.receipts.length === 0 && <p>No receipts recorded.</p>}
          {data.receipts.map((p) => (
            <article key={p.id} className="border rounded p-3 break-words">
              <h3>Receipt {p.id}</h3>
              <Button variant="outline" onClick={() => setPrintId(p.id)}>
                View receipt
              </Button>
              <p>
                {new Date(p.paidAt).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}{" "}
                · ₹{p.amount} · {p.method}
              </p>
              <p>
                {p.reference
                  ? "Reference: " + p.reference
                  : "No external reference"}
              </p>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
