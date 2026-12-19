import { Suspense } from "react";
import { LoadingSkeleton } from "@/components/shared/states";
import { RouterProvider } from "react-router-dom";
import { Providers } from "./providers";
import { router } from "./router";
export function App() {
  return (
    <Providers>
      <Suspense fallback={<LoadingSkeleton />}>
        <RouterProvider router={router} />
      </Suspense>
    </Providers>
  );
}
