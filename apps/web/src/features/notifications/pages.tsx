import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCheck, Check } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/shared/display";
import {
  ErrorState,
  EmptyState,
  LoadingSkeleton,
} from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { display } from "@/lib/utils";
import type { FeaturePage } from "./types";

type NotificationFeed = {
  items: Array<{
    id: string;
    title: string;
    message: string;
    readAt: string | null;
    createdAt: string;
  }>;
  unreadCount: number;
};

export function Page({ page }: { page: FeaturePage }) {
  const cache = useQueryClient();
  const feed = useQuery({
    queryKey: ["notifications-feed"],
    queryFn: async () =>
      (await api<NotificationFeed>("notifications/feed")).data,
  });

  const markOne = useMutation({
    mutationFn: (id: string) => api(`notifications/${id}/read`, {}),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["notifications-feed"] });
    },
  });

  const markAll = useMutation({
    mutationFn: () => api("notifications/read-all", {}),
    onSuccess: () => {
      toast.success("All notifications marked as read");
      void cache.invalidateQueries({ queryKey: ["notifications-feed"] });
    },
  });

  if (feed.isPending) return <LoadingSkeleton />;
  if (feed.error)
    return <ErrorState error={feed.error} retry={() => void feed.refetch()} />;

  return (
    <div className="grid gap-5 max-w-3xl">
      <PageHeader page={page}>
        <Button
          variant="outline"
          disabled={!feed.data.unreadCount || markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          <CheckCheck size={15} /> Mark all read ({feed.data.unreadCount})
        </Button>
      </PageHeader>
      {feed.data.items.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-3">
          {feed.data.items.map((n) => (
            <article
              key={n.id}
              className={`panel p-4 flex justify-between gap-4 items-start ${!n.readAt ? "border-primary/40 bg-tint/20" : ""}`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <strong>{n.title}</strong>
                  <StatusBadge status={n.readAt ? "COMPLETED" : "QUEUED"} />
                </div>
                <p className="text-sm text-foreground/80 mt-1">{n.message}</p>
                <time className="text-xs text-secondary block mt-1">
                  {display(n.createdAt)}
                </time>
              </div>
              {!n.readAt && (
                <Button
                  variant="ghost"
                  disabled={markOne.isPending}
                  onClick={() => markOne.mutate(n.id)}
                >
                  <Check size={15} /> Read
                </Button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
