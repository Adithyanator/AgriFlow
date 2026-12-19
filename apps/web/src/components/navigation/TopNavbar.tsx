import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Bell, Search, Menu, ChevronDown, LogOut } from "lucide-react";
import { toast } from "sonner";
import { logout } from "@/features/auth/api";
import { useAccount } from "@/features/auth/hooks";
import { allowedPages } from "@/config/pages";
import { human } from "@/lib/utils";
import { records, defaults } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/forms";
import { FormDialog, DetailDrawer } from "@/components/shared/dialogs";
import { AppSidebar } from "./AppSidebar";
export function MobileNavigation() {
  const [open, set] = useState(false);
  return (
    <div className="lg:hidden">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Menu"
        onClick={() => set(true)}
      >
        <Menu />
      </Button>
      {open && (
        <DetailDrawer title="Menu" onClose={() => set(false)}>
          <AppSidebar close={() => set(false)} />
        </DetailDrawer>
      )}
    </div>
  );
}
export function NotificationBell() {
  const user = useAccount();
  const unread = useQuery({
    queryKey: ["unread", user.id],
    queryFn: () =>
      records("notifications", { ...defaults, status: "UNREAD", limit: 1 }),
  });
  return (
    <Link
      aria-label="Notifications"
      className="relative p-2"
      to="/notifications"
    >
      <Bell size={19} />
      {!!unread.data?.meta.total && (
        <span className="absolute top-1 right-2 bg-danger size-2 rounded-full" />
      )}
    </Link>
  );
}
export function TopNavbar() {
  const account = useAccount(),
    cache = useQueryClient(),
    navigate = useNavigate();
  const [dialog, set] = useState(""),
    [q, search] = useState("");
  const results = allowedPages(account.role).filter((p) =>
    (p.title + " " + p.path).toLowerCase().includes(q.toLowerCase()),
  );
  async function signOut() {
    try {
      await logout();
      cache.clear();
      navigate("/login", { replace: true });
    } catch {
      toast.error("Sign out failed. Please retry.");
    }
  }
  return (
    <div className="sticky top-0 z-20 border-b bg-white flex gap-2 sm:gap-4 h-17 items-center px-3 sm:px-7">
      <MobileNavigation />
      <button
        className="inline-flex gap-2 items-center text-secondary text-sm mr-auto"
        aria-label="Search pages"
        onClick={() => set("Search pages")}
      >
        <Search size={18} />
        <span className="hidden sm:block">Search pages…</span>
      </button>
      <NotificationBell />
      <button
        className="flex gap-2 items-center border-l pl-3"
        aria-label="Account menu"
        onClick={() => set("Account")}
      >
        <span className="rounded-full size-9 bg-accent/10 text-accent font-bold grid place-items-center">
          {account.name
            .split(" ")
            .map((v) => v[0])
            .slice(0, 2)}
        </span>
        <span className="text-left hidden sm:block font-semibold">
          {account.name}
          <span className="block text-xs font-normal text-secondary">
            {human(account.role)}
          </span>
        </span>
        <ChevronDown size={14} />
      </button>
      {dialog && (
        <FormDialog title={dialog} onClose={() => set("")}>
          {dialog === "Account" ? (
            <div className="stack">
              <Link to="/profile" onClick={() => set("")}>
                My Profile
              </Link>
              <Button variant="outline" onClick={signOut}>
                <LogOut />
                Sign out
              </Button>
            </div>
          ) : (
            <div className="stack">
              <SearchInput
                value={q}
                onChange={search}
                placeholder="Find a page"
              />
              {!results.length && <p>No pages found</p>}
              {results.map((p) => (
                <Link
                  className="hover:underline"
                  key={p.path}
                  to={p.path}
                  onClick={() => set("")}
                >
                  {p.title}
                </Link>
              ))}
            </div>
          )}
        </FormDialog>
      )}
    </div>
  );
}
