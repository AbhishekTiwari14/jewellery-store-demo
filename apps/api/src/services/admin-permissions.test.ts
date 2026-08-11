import { describe, expect, it } from "vitest";

import { ADMIN_PERMISSIONS, type AdminRole } from "@jewellery/contracts";

import {
  ADMIN_ROLE_PERMISSIONS,
  roleHasPermission,
} from "./admin-permissions.js";

describe("admin role permissions", () => {
  it("defines a permission map for every role without unknown permissions", () => {
    const roles = Object.keys(ADMIN_ROLE_PERMISSIONS) as AdminRole[];

    expect(roles.sort()).toEqual([
      "fulfilment",
      "manager",
      "marketing",
      "owner",
    ]);
    for (const permissions of Object.values(ADMIN_ROLE_PERMISSIONS)) {
      expect(
        permissions.every((permission) => ADMIN_PERMISSIONS.includes(permission)),
      ).toBe(true);
    }
  });

  it("keeps sensitive administration owner-only", () => {
    expect(roleHasPermission("owner", "admin.sessions.revoke")).toBe(true);
    expect(roleHasPermission("manager", "admin.sessions.revoke")).toBe(false);
    expect(roleHasPermission("owner", "analytics.backfill")).toBe(true);
    expect(roleHasPermission("manager", "analytics.backfill")).toBe(false);
    expect(roleHasPermission("owner", "reports.generate")).toBe(true);
    expect(roleHasPermission("owner", "demo.manage")).toBe(true);
    expect(roleHasPermission("manager", "demo.manage")).toBe(false);
    expect(roleHasPermission("manager", "reports.generate")).toBe(false);
    expect(roleHasPermission("manager", "reports.view")).toBe(true);
    expect(roleHasPermission("fulfilment", "inventory.view")).toBe(true);
    expect(roleHasPermission("fulfilment", "inventory.adjust")).toBe(false);
    expect(roleHasPermission("marketing", "orders.fulfil")).toBe(false);
    expect(roleHasPermission("manager", "orders.refund")).toBe(true);
    expect(roleHasPermission("fulfilment", "orders.refund")).toBe(false);
  });
});
