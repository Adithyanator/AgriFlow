import { ResourcePage } from "@/components/shared/ResourcePage";
import type { FeaturePage } from "./types";
import { useRecords } from "./hooks";
import { options } from "./components";
export function Page({ page }: { page: FeaturePage }) {
  return <ResourcePage page={page} useRecords={useRecords} options={options} />;
}
