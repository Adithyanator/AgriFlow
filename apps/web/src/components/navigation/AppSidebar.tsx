import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  MessagesSquare,
  UsersRound,
  MapPin,
  CalendarDays,
  CloudRain,
  Tractor,
  ClipboardList,
  Settings,
  ChartColumn,
  Coins,
  Boxes,
  Wrench,
  Landmark,
  Bell,
  User,
  PanelLeftClose,
  PanelLeftOpen,
  Route,
  Warehouse,
  Clock,
  FileText,
  Fuel,
  HandCoins,
  TriangleAlert,
} from "lucide-react";
import { useAccount } from "@/features/auth/hooks";
import { allowedPages } from "@/config/pages";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
const icons: Record<string, typeof FileText> = {
  dashboard: LayoutDashboard,
  requests: MessagesSquare,
  farmers: UsersRound,
  fields: MapPin,
  groups: UsersRound,
  bookings: ClipboardList,
  schedule: CalendarDays,
  queue: Route,
  weather: CloudRain,
  availability: Clock,
  disruptions: TriangleAlert,
  fleet: Tractor,
  inventory: Boxes,
  tools: Warehouse,
  breakdowns: TriangleAlert,
  maintenance: Wrench,
  finance: Landmark,
  payroll: Coins,
  reports: ChartColumn,
  profile: User,
  settings: Settings,
  notifications: Bell,
  admin: UsersRound,
  jobs: ClipboardList,
  subsidies: HandCoins,
  fuel: Fuel,
  operator: Tractor,
  mechanic: Wrench,
  farmer: LayoutDashboard,
};
const groups: Record<string, string[]> = {
  Workspace: [
    "dashboard",
    "operator",
    "mechanic",
    "farmer",
    "requests",
    "farmers",
    "fields",
    "groups",
  ],
  Operations: [
    "bookings",
    "queue",
    "schedule",
    "availability",
    "disruptions",
    "weather",
    "jobs",
    "fuel",
    "operator/",
    "farmer/",
  ],
  Assets: ["fleet", "maintenance", "breakdowns", "inventory", "tools"],
  Business: ["finance", "payroll", "subsidies", "reports"],
  Administration: ["admin/users", "settings", "notifications", "profile"],
};
export function AppSidebar({
  compact = false,
  toggle,
  close,
}: {
  compact?: boolean;
  toggle?: () => void;
  close?: () => void;
}) {
  const all = allowedPages(useAccount().role);
  return (
    <div className="flex flex-col h-full bg-white">
      <div className="flex items-center justify-between gap-2 p-4 min-h-17">
        {!compact && (
          <span className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <img width="35" alt="" src="/mark.svg" />
            AgriFlow
          </span>
        )}
        {toggle && (
          <Button
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            variant="ghost"
            size="icon"
            onClick={toggle}
          >
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        )}
      </div>
      <nav
        aria-label="Modules"
        className="overflow-y-auto min-h-0 px-3 pb-6 grow"
      >
        {Object.entries(groups).map(([group, keys]) => {
          const entries = keys.flatMap((k) =>
            all.filter((p) =>
              k.endsWith("/") ? p.path.startsWith("/" + k) : p.path === "/" + k,
            ),
          );
          return entries.length ? (
            <div key={group} className="mb-4 pt-2">
              {!compact && (
                <h2 className="eyebrow px-3 mb-2 text-[10px]!">{group}</h2>
              )}
              {entries.map((p) => {
                const Icon = icons[p.path.slice(1).split("/")[0]] ?? FileText;
                const name = p.title
                  .replace("Booking Management", "Bookings")
                  .replace("Field Management", "Fields")
                  .replace("Breakdown Management", "Breakdowns")
                  .replace(" Directory", "s")
                  .replace("Scheduling Calendar", "Schedule")
                  .replace("Equipment Fleet", "Fleet")
                  .replace("Business Overview", "Overview")
                  .replace("Notification Centre", "Notifications");
                return (
                  <NavLink
                    end={["/farmer", "/operator"].includes(p.path)}
                    title={p.title}
                    aria-label={p.title}
                    key={p.path}
                    onClick={close}
                    to={p.path}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 min-h-10 rounded-lg px-3 text-[13px] font-medium mb-0.5",
                        compact && "justify-center px-0",
                        isActive
                          ? "bg-tint text-primary font-semibold"
                          : "hover:bg-background text-foreground/80",
                      )
                    }
                  >
                    <Icon size={17} strokeWidth={1.8} />
                    {!compact && name}
                  </NavLink>
                );
              })}
            </div>
          ) : null;
        })}
      </nav>
      {!compact && (
        <div className="border-t px-5 py-4 text-xs">
          <strong>Dharti Agri Rentals</strong>
          <div className="text-secondary mt-1">Indore, Madhya Pradesh</div>
        </div>
      )}
    </div>
  );
}
