import { useParams } from "react-router-dom";
import { InvoiceList } from "./InvoiceList";
import { InvoiceDetails } from "./InvoiceDetails";
import { ResourcePage } from "@/components/shared/ResourcePage";
import type { FeaturePage } from "./types";
import { useRecords } from "./hooks";
import { options } from "./components";
export function Page({ page }: { page: FeaturePage }) {
  const { id } = useParams();
  if (page.resource === "invoices")
    return id ? (
      <InvoiceDetails key={id} page={page} id={id} />
    ) : (
      <InvoiceList key={page.path} page={page} />
    );
  return <ResourcePage page={page} useRecords={useRecords} options={options} />;
}
