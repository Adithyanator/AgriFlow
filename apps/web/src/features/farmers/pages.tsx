import { useParams } from "react-router-dom";
import { ResourcePage } from "@/components/shared/ResourcePage";
import { PageHeader } from "@/components/shared/display";
import type { FeaturePage } from "./types";
import { useRecords } from "./hooks";
import { options } from "./components";
import { FarmerForm } from "./FarmerForm";
import { Profile } from "./Profile";
export function Page({ page }: { page: FeaturePage }) {
  const { id } = useParams();
  if (page.path === "/farmers/new")
    return (
      <div className="stack">
        <PageHeader page={page} />
        <section className="panel p-5 max-w-2xl">
          <FarmerForm />
        </section>
      </div>
    );
  if (id)
    return (
      <div className="stack">
        <PageHeader page={page} />
        <Profile id={id} />
      </div>
    );
  return <ResourcePage page={page} useRecords={useRecords} options={options} />;
}
