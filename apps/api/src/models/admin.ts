import { ADMIN_ROLES } from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const adminUserSchema = new Schema(
  {
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    deletedAt: { default: null, type: Date },
    email: { ...requiredString, lowercase: true },
    isActive: { default: true, type: Boolean },
    lastLoginAt: { default: null, type: Date },
    name: requiredString,
    passwordHash: {
      match: /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/,
      required: true,
      select: false,
      type: String,
    },
    role: { enum: ADMIN_ROLES, required: true, type: String },
  },
  baseSchemaOptions,
);

adminUserSchema.index(
  { brandId: 1, email: 1 },
  { name: "admin_user_brand_email_unique", unique: true },
);
adminUserSchema.index(
  { brandId: 1, role: 1, isActive: 1 },
  { name: "admin_user_role_active" },
);

export const adminSessionSchema = new Schema(
  {
    adminUserId: {
      index: true,
      ref: "AdminUser",
      required: true,
      type: Schema.Types.ObjectId,
    },
    brandId: { index: true, ref: "Brand", required: true, type: Schema.Types.ObjectId },
    expiresAt: { required: true, type: Date },
    lastUsedAt: { default: Date.now, required: true, type: Date },
    revokedAt: { default: null, type: Date },
    rotatedAt: { default: null, type: Date },
    tokenHash: {
      match: /^[a-f0-9]{64}$/,
      required: true,
      select: false,
      type: String,
    },
  },
  baseSchemaOptions,
);

adminSessionSchema.index(
  { tokenHash: 1 },
  { name: "admin_session_token_hash_unique", unique: true },
);
adminSessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "admin_session_expiry_ttl" },
);
adminSessionSchema.index(
  { brandId: 1, adminUserId: 1, revokedAt: 1, expiresAt: 1 },
  { name: "admin_session_user_active" },
);

export type AdminUser = InferSchemaType<typeof adminUserSchema>;
export type AdminSession = InferSchemaType<typeof adminSessionSchema>;
export const AdminUserModel =
  (models.AdminUser as Model<AdminUser> | undefined) ??
  model<AdminUser>("AdminUser", adminUserSchema);
export const AdminSessionModel =
  (models.AdminSession as Model<AdminSession> | undefined) ??
  model<AdminSession>("AdminSession", adminSessionSchema);
