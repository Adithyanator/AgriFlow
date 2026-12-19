import { Outlet } from "react-router-dom";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { AppSidebar } from "@/components/navigation/AppSidebar";
import { TopNavbar } from "@/components/navigation/TopNavbar";
export function Workspace({ touch = false }: { touch?: boolean }) {
  const [compact, set] = useState(false);
  return (
    <div className={cn("flex min-h-dvh", touch && "mobile-work")}>
      <aside
        className={cn(
          "hidden lg:block sticky top-0 h-dvh border-r shrink-0",
          compact ? "w-18" : "w-62",
        )}
      >
        <AppSidebar compact={compact} toggle={() => set(!compact)} />
      </aside>
      <div className="min-w-0 grow">
        <TopNavbar />
        <main className="mx-auto max-w-[1440px] p-4 md:p-7 pb-16">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
