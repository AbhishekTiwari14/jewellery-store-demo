import { z } from "zod";

import { adminRoleSchema } from "./statuses.js";

export const ADMIN_PERMISSIONS = [
  "admin.dashboard.view",
  "admin.sessions.revoke",
  "admin.users.manage",
  "analytics.view",
  "analytics.backfill",
  "brand.manage",
  "catalogue.manage",
  "demo.manage",
  "inventory.adjust",
  "inventory.view",
  "marketing.manage",
  "media.manage",
  "orders.fulfil",
  "orders.refund",
  "orders.view",
  "reports.generate",
  "reports.view",
] as const;
export const adminPermissionSchema = z.enum(ADMIN_PERMISSIONS);
export type AdminPermission = z.infer<typeof adminPermissionSchema>;

export const ADMIN_AUTH_AUDIT_EVENTS = [
  "access_forbidden",
  "login_failed",
  "login_succeeded",
  "logout",
  "session_expired",
  "session_revoked",
  "session_rotated",
  "sessions_revoked",
] as const;
export const adminAuthAuditEventSchema = z.enum(ADMIN_AUTH_AUDIT_EVENTS);
export type AdminAuthAuditEvent = z.infer<typeof adminAuthAuditEventSchema>;

export const adminLoginBodySchema = z
  .object({
    email: z.email().max(254).transform((value) => value.toLowerCase()),
    password: z.string().min(8).max(128),
  })
  .strict();
export type AdminLoginBody = z.infer<typeof adminLoginBodySchema>;

export const adminSessionTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, "Expected a valid opaque admin session token.");

export const adminSessionViewSchema = z
  .object({
    brand: z
      .object({
        id: z.string().min(1),
        name: z.string().min(1),
      })
      .strict(),
    expiresAt: z.iso.datetime(),
    permissions: z.array(adminPermissionSchema),
    user: z
      .object({
        email: z.email(),
        id: z.string().min(1),
        name: z.string().min(1),
        role: adminRoleSchema,
      })
      .strict(),
  })
  .strict();
export type AdminSessionView = z.infer<typeof adminSessionViewSchema>;

export const adminLogoutResultSchema = z
  .object({ loggedOut: z.literal(true) })
  .strict();
export type AdminLogoutResult = z.infer<typeof adminLogoutResultSchema>;

export const adminRevokeOtherSessionsResultSchema = z
  .object({ revokedCount: z.number().int().nonnegative() })
  .strict();
export type AdminRevokeOtherSessionsResult = z.infer<
  typeof adminRevokeOtherSessionsResultSchema
>;
