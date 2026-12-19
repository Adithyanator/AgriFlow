import { createBrowserRouter, Navigate } from "react-router-dom";
import { home } from "@agriflow/shared";
import { pages } from "@/config/pages";
import { useAccount } from "@/features/auth/hooks";
import { ProtectedRoute } from "@/components/navigation/guards";
import { SystemPage } from "@/components/shared/states";
import { AdminLayout } from "@/layouts/AdminLayout";
import { OperatorLayout } from "@/layouts/OperatorLayout";
import { MechanicLayout } from "@/layouts/MechanicLayout";
import { FarmerLayout } from "@/layouts/FarmerLayout";
import { AuthLayout } from "@/layouts/AuthLayout";
function Layout() {
  const LayoutComponent = {
    OWNER: AdminLayout,
    DISPATCHER: AdminLayout,
    OPERATOR: OperatorLayout,
    MECHANIC: MechanicLayout,
    FARMER: FarmerLayout,
  }[useAccount().role];
  return <LayoutComponent />;
}
function Landing() {
  return <Navigate replace to={home[useAccount().role]} />;
}
const login = pages.find((p) => p.path === "/login")!;
export const router = createBrowserRouter([
  {
    errorElement: <SystemPage code={500} />,
    children: [
      {
        element: <AuthLayout />,
        children: [{ path: "/login", element: <login.Page page={login} /> }],
      },
      {
        element: (
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        ),
        children: [
          { path: "/", element: <Landing /> },
          ...pages
            .filter((p) => p !== login)
            .map(({ Page, ...page }) => ({
              path: page.path,
              element: (
                <ProtectedRoute roles={page.roles}>
                  <Page key={page.path} page={page} />
                </ProtectedRoute>
              ),
            })),
        ],
      },
      { path: "/403", element: <SystemPage code={403} /> },
      { path: "/error", element: <SystemPage code={500} /> },
      { path: "*", element: <SystemPage code={404} /> },
    ],
  },
]);
