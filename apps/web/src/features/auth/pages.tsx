import { Navigate } from "react-router-dom";
import { useSession } from "./hooks";
import { LoginForm } from "./components";
import { ErrorState, LoadingSkeleton } from "@/components/shared/states";
import { PageHeader, StatusBadge } from "@/components/shared/display";
import { useLanguage } from "@/lib/i18n";
import type { FeaturePage } from "./types";
export function Page({ page }: { page: FeaturePage }) {
  const q = useSession();
  const { t } = useLanguage();
  if (q.isPending) return <LoadingSkeleton />;
  if (q.error)
    return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  if (page.path === "/login")
    return q.data ? (
      <Navigate to="/" replace />
    ) : (
      <>
        <p className="eyebrow text-accent mb-2">प्रवेश · Sign in</p>
        <h1>{t("Welcome back")}</h1>
        <p className="muted mt-2 mb-7">{page.description}</p>
        <LoginForm />
        <p className="text-xs text-secondary mt-7 border-t pt-4">
          For account access, contact your rental office.
        </p>
      </>
    );
  return q.data ? (
    <div className="stack">
      <PageHeader page={page} />
      <section className="panel p-6">
        <h2>{q.data.name}</h2>
        <p className="muted mb-4">{q.data.email}</p>
        <StatusBadge status={q.data.role} />
      </section>
    </div>
  ) : (
    <Navigate to="/login" replace />
  );
}
