export const PERMISSIONS = {
  "dashboard.view": "View the dashboard",
  "finance.view": "View restricted financial indicators",
  "calendar.view": "View the calendar",
  "bookings.view": "View bookings",
  "bookings.create": "Create bookings",
  "bookings.update": "Edit bookings",
  "bookings.cancel": "Cancel bookings",
  "bookings.backdate": "Create or edit bookings in the past",
  "blocks.manage": "Manage court blocks",
  "courts.view": "View courts",
  "courts.create": "Create courts",
  "courts.update": "Edit courts",
  "courts.delete": "Delete courts",
  "users.view": "View employees",
  "users.create": "Create employees",
  "users.update": "Edit employees",
  "users.deactivate": "Deactivate employees",
  "roles.manage": "Manage roles and permissions",
  "customers.view": "View customers",
  "customers.create": "Create customers",
  "customers.update": "Edit customers",
  "reports.view": "View reports",
  "settings.manage": "Manage establishment settings",
} as const;

export type PermissionCode = keyof typeof PERMISSIONS;

export const SYSTEM_ROLES = {
  SUPER_ADMIN: {
    name: "Super Admin",
    description: "Acesso completo ao estabelecimento",
    permissions: Object.keys(PERMISSIONS) as PermissionCode[],
  },
  MANAGER: {
    name: "Gerente",
    description: "Operação do estabelecimento",
    permissions: [
      "dashboard.view",
      "finance.view",
      "calendar.view",
      "bookings.view",
      "bookings.create",
      "bookings.update",
      "bookings.cancel",
      "bookings.backdate",
      "blocks.manage",
      "courts.view",
      "users.view",
      "customers.view",
      "customers.create",
      "customers.update",
      "reports.view",
    ],
  },
  ATTENDANT: {
    name: "Atendente",
    description: "Atendimento e operação diária",
    permissions: [
      "calendar.view",
      "bookings.view",
      "bookings.create",
      "bookings.update",
      "bookings.cancel",
      "courts.view",
      "customers.view",
      "customers.create",
      "customers.update",
    ],
  },
} as const satisfies Record<string, { name: string; description: string; permissions: readonly PermissionCode[] }>;

export type SystemRoleKey = keyof typeof SYSTEM_ROLES;
