# Interface guide

Use the Tailwind theme in apps/web/src/styles/index.css, system sans-serif with Inter first, 14 px body, compact tables, restrained borders and 44 px touch controls for field work. Use the shared Button and native dialog focus management. Navigation must work by keyboard. Give every icon-only action a label. Use text alongside status color. Use Indian currency grouping and IST for time display.

| Token      | Value   |
| ---------- | ------- |
| primary    | #166534 |
| accent     | #714B67 |
| background | #F8FAF8 |
| surface    | #FFFFFF |
| foreground | #17251B |
| secondary  | #64748B |
| warning    | #D97706 |
| danger     | #DC2626 |
| info       | #2563EB |

Use PageHeader with Breadcrumbs, permission-gated buttons, FilterBar, DataTable with mobile cards and Pagination. Display LoadingSkeleton, ErrorState with retry, or EmptyState as appropriate. StatusBadge, StatCard, CurrencyDisplay, AreaDisplay and ActivityTimeline live in shared/display.tsx. FormField, FileUpload, PhotoCapture, SignaturePad, SearchInput and DateRangePicker live in components/forms. Use FormDialog, ConfirmDialog and DetailDrawer for secondary tasks. Use ChartContainer, CalendarContainer and Sonner toasts only with real data. Mark planned actions explicitly and disable them. The layout uses the shared TopNavbar, AppSidebar, MobileNavigation, NotificationBell, ProtectedRoute and PermissionGuard.
