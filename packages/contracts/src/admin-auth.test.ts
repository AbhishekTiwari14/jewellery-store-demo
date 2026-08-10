import { describe, expect, it } from "vitest";

import {
  ADMIN_PERMISSIONS,
  adminLoginBodySchema,
  adminSessionTokenSchema,
  adminSessionViewSchema,
} from "./admin-auth.js";

describe("admin authentication contracts", () => {
  it("normalizes login email and rejects browser-supplied extras", () => {
    expect(
      adminLoginBodySchema.parse({
        email: "OWNER@EXAMPLE.TEST",
        password: "secure-password",
      }),
    ).toEqual({ email: "owner@example.test", password: "secure-password" });
    expect(
      adminLoginBodySchema.safeParse({
        email: "owner@example.test",
        password: "secure-password",
        role: "owner",
      }).success,
    ).toBe(false);
  });

  it("requires fixed-length URL-safe opaque tokens", () => {
    expect(adminSessionTokenSchema.safeParse("a".repeat(43)).success).toBe(true);
    expect(adminSessionTokenSchema.safeParse("guessable").success).toBe(false);
  });

  it("validates only declared permissions in session views", () => {
    const session = adminSessionViewSchema.parse({
      brand: { id: "brand-id", name: "Demo Brand" },
      expiresAt: "2026-08-10T12:00:00.000Z",
      permissions: [ADMIN_PERMISSIONS[0]],
      user: {
        email: "owner@example.test",
        id: "user-id",
        name: "Owner",
        role: "owner",
      },
    });

    expect(session.permissions).toEqual(["admin.dashboard.view"]);
  });
});
