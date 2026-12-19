import { ReportFault } from "../maintenance/pages";
import { useAccount } from "@/features/auth/hooks";
import { ResourcePage } from "@/components/shared/ResourcePage";
import type { FeaturePage } from "./types";
import { useRecords } from "./hooks";
import { options } from "./components";
export function Page({ page }: { page: FeaturePage }) {
  return (
    <div className="stack gap-4">
      {useAccount().role === "OWNER" && <ReportFault />}
      <ResourcePage page={page} useRecords={useRecords} options={options} />
    </div>
  );
}
