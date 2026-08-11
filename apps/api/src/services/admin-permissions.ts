import {
  ADMIN_PERMISSIONS,
  type AdminPermission,
  type AdminRole,
} from "@jewellery/contracts";

export const ADMIN_ROLE_PERMISSIONS = {
  fulfilment: [
    "admin.dashboard.view",
    "inventory.view",
    "orders.fulfil",
    "orders.view",
  ],
  manager: [
    "admin.dashboard.view",
    "analytics.view",
    "catalogue.manage",
    "inventory.adjust",
    "inventory.view",
    "marketing.manage",
    "media.manage",
    "reports.view",
    "orders.fulfil",
    "orders.refund",
    "orders.view",
  ],
  marketing: [
    "admin.dashboard.view",
    "analytics.view",
    "catalogue.manage",
    "marketing.manage",
    "media.manage",
    "reports.view",
  ],
  owner: ADMIN_PERMISSIONS,
  viewer: [
    "admin.dashboard.view",
    "analytics.view",
    "inventory.view",
    "orders.view",
    "reports.view",
  ],
} as const satisfies Readonly<Record<AdminRole, readonly AdminPermission[]>>;

export function permissionsForRole(
  role: AdminRole,
): readonly AdminPermission[] {
  return ADMIN_ROLE_PERMISSIONS[role];
}

export function roleHasPermission(
  role: AdminRole,
  permission: AdminPermission,
): boolean {
  return (ADMIN_ROLE_PERMISSIONS[role] as readonly AdminPermission[]).includes(
    permission,
  );
}
