import { ResourcePage } from "@/components/shared/ResourcePage";
import type { FeaturePage } from "./types";
import { useRecords } from "./hooks";
import { options } from "./components";

const hindiTitles: Record<string, string> = {
  "/farmer": "मेरा खाता · Account & Harvest Credit",
  "/farmer/bookings": "मेरी बुकिंग · Service Requests",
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
      <ResourcePage page={page} useRecords={useRecords} options={options} />
    </div>
  );
}
