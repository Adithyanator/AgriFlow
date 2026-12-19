import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Row } from "@agriflow/shared";
import { api } from "@/lib/api";
import { PhotoCapture } from "@/components/forms";
import type { PageSpec } from "@/config/pages";
import { Button } from "@/components/ui/button";
export function JobActions({ page, rows }: { page: PageSpec; rows: Row[] }) {
  const cache = useQueryClient();
  const job = rows[0];
  const photo = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("photo", file);
      return api("jobs/" + job.id + "/photos", body);
    },
    onSuccess: () => {
      toast.success("Photo saved");
      void cache.invalidateQueries({ queryKey: ["records"] });
    },
  });
  return page.path === "/operator/jobs/:id" ? (
    <>
      <section className="panel min-w-0 p-3 sticky top-17 z-10">
        <p className="muted mb-2">Execution controls · Planned</p>
        <div className="flex gap-2 overflow-auto">
          {[
            "Start job",
            "Pause",
            "Resume",
            "Add diesel",
            "Report fault",
            "Confirm",
            "Complete",
          ].map((v) => (
            <Button variant="outline" disabled key={v}>
              {v}
            </Button>
          ))}
        </div>
      </section>
      {job.status !== "COMPLETED" && (
        <section className="panel p-4 stack">
          <h2>Field photo</h2>
          <p className="muted">JPEG or PNG · up to 5 MB · saves on selection</p>
          {photo.isPending ? (
            "Uploading…"
          ) : (
            <PhotoCapture
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) photo.mutate(file);
              }}
            />
          )}
          {photo.error && <p role="alert">{photo.error.message}</p>}
        </section>
      )}
    </>
  ) : null;
}
