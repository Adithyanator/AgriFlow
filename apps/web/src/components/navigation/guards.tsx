import { Navigate, Outlet } from "react-router-dom";
import type { ReactNode } from "react";
import { can, type Role, type Resource } from "@agriflow/shared";
import { useSession, useAccount } from "@/features/auth/hooks";
import { LoadingSkeleton, ErrorState } from "@/components/shared/states";
export function ProtectedRoute({
  roles,
  children,
}: {
  roles?: Role[];
  children?: ReactNode;
}) {
  const q = useSession();
  if (q.isPending) return <LoadingSkeleton />;
  if (q.error)
    return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  if (!q.data) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(q.data.role))
    return <Navigate to="/403" replace />;
  return children ?? <Outlet />;
}
export function PermissionGuard({
  resource,
  children,
  write = true,
}: {
  resource: Resource;
  children: ReactNode;
  write?: boolean;
}) {
  return can(useAccount().role, resource, write) ? children : null;
}
