import type { PermissionCode } from "@/modules/auth/permissions";

export const MENU: { href: string; label: string; permission: PermissionCode }[] = [
  { href: "/dashboard", label: "Dashboard", permission: "dashboard.view" },
  { href: "/calendar", label: "Calendário", permission: "calendar.view" },
  { href: "/bookings", label: "Reservas", permission: "bookings.view" },
  { href: "/courts", label: "Quadras", permission: "courts.view" },
  { href: "/customers", label: "Clientes", permission: "customers.view" },
  { href: "/employees", label: "Funcionários", permission: "users.view" },
  { href: "/reports", label: "Relatórios", permission: "reports.view" },
  { href: "/settings", label: "Configurações", permission: "settings.manage" },
];
