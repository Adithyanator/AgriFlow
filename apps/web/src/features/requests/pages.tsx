import type { FeaturePage } from "./types";
import { Inbox } from "./Inbox";
export function Page({ page }: { page: FeaturePage }) {
  return <Inbox page={page} />;
}
