import type { InvoiceStatus, Row } from "@agriflow/shared";
import type { PageSpec } from "@/config/pages";
export type FeaturePage = PageSpec & {
  resource: "invoices" | "payments" | "khata" | "deposits";
};
export type BillFilters = {
  q: string;
  status: string;
  from: string;
  to: string;
  overdue: boolean;
  page: number;
};
export type Bill = Row & {
  number: string;
  status: InvoiceStatus;
  farmerName: string;
  issuedAt: string | null;
  dueAt: string | null;
  rounding: string;
  subtotal: string;
  taxPercent: string;
  tax: string;
  total: string;
  collected: string;
  outstanding: string | null;
  overdue: boolean;
};
export type Summary = {
  invoiced: string;
  collected: string;
  outstanding: string;
  overdue: number;
};
export type BillDetail = Bill & {
  canVoid: boolean;
  farmer: { name: string; phone: string; village: { name: string } };
  lines: {
    id: string;
    quantity: string;
    unitPrice: string;
    amount: string;
    description: string;
    unit: string | null;
    jobId: string | null;
    finishedAt: string | null;
    equipment: { name: string; registration: string } | null;
  }[];
};
