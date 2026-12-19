import { Inbox, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
export function LoadingSkeleton() {
  return (
    <div className="panel stack p-5" aria-busy="true" role="status">
      <span className="sr-only">Loading</span>
      {[1, 2, 3].map((n) => (
        <div
          key={n}
          className="h-10 motion-safe:animate-pulse bg-muted rounded-md"
        />
      ))}
    </div>
  );
}
export function EmptyState({
  title = "No matching records",
  description = "Try another search or change the filter.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="panel p-10 text-center">
      <Inbox className="mx-auto mb-3 text-primary" />
      <h2>{title}</h2>
      <p className="muted mt-1">{description}</p>
    </div>
  );
}
export function ErrorState({
  error,
  retry,
}: {
  error: Error;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="panel p-6 stack justify-items-start">
      <TriangleAlert className="text-danger" />
      <h2>{error.message}</h2>
      {retry && <Button onClick={retry}>Retry</Button>}
    </div>
  );
}
export function SystemPage({ code }: { code: 403 | 404 | 500 }) {
  return (
    <main className="min-h-dvh grid place-items-center">
      <div className="panel p-10 text-center stack">
        <h1>
          {code} ·{" "}
          {
            {
              403: "Forbidden",
              404: "Page not found",
              500: "Unexpected error",
            }[code]
          }
        </h1>
        <p className="muted">
          {code === 403
            ? "This account cannot open this page."
            : "Return to your workspace and try again."}
        </p>
        <Link to="/" className="text-primary font-semibold">
          Go home
        </Link>
      </div>
    </main>
  );
}
