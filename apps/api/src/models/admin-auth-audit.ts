import {
  ADMIN_AUTH_AUDIT_EVENTS,
  ADMIN_PERMISSIONS,
} from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const adminAuthAuditSchema = new Schema(
  {
    adminUserId: {
      default: null,
      immutable: true,
      ref: "AdminUser",
      type: Schema.Types.ObjectId,
    },
    brandId: {
      immutable: true,
      index: true,
      ref: "Brand",
      required: true,
      type: Schema.Types.ObjectId,
    },
    emailHash: {
      default: null,
      immutable: true,
      match: /^[a-f0-9]{64}$/,
      select: false,
      type: String,
    },
    event: {
      enum: ADMIN_AUTH_AUDIT_EVENTS,
      immutable: true,
      required: true,
      type: String,
    },
    ipHash: {
      immutable: true,
      match: /^[a-f0-9]{64}$/,
      required: true,
      select: false,
      type: String,
    },
    occurredAt: { immutable: true, required: true, type: Date },
    permission: {
      default: null,
      enum: [...ADMIN_PERMISSIONS, null],
      immutable: true,
      type: String,
    },
    reasonCode: { ...requiredString, immutable: true },
    requestId: { ...requiredString, immutable: true },
    sessionId: {
      default: null,
      immutable: true,
      ref: "AdminSession",
      type: Schema.Types.ObjectId,
    },
    userAgentHash: {
      immutable: true,
      match: /^[a-f0-9]{64}$/,
      required: true,
      select: false,
      type: String,
    },
  },
  baseSchemaOptions,
);

adminAuthAuditSchema.pre(
  ["deleteMany", "deleteOne", "findOneAndDelete", "findOneAndReplace", "findOneAndUpdate", "replaceOne", "updateMany", "updateOne"],
  function preventAuditMutation() {
    throw new Error("Admin authentication audit entries are immutable.");
  },
);

adminAuthAuditSchema.index(
  { brandId: 1, event: 1, occurredAt: -1 },
  { name: "admin_auth_audit_event_time" },
);
adminAuthAuditSchema.index(
  { brandId: 1, adminUserId: 1, occurredAt: -1 },
  { name: "admin_auth_audit_user_time" },
);
adminAuthAuditSchema.index(
  { sessionId: 1, occurredAt: -1 },
  { name: "admin_auth_audit_session_time" },
);

export type AdminAuthAudit = InferSchemaType<typeof adminAuthAuditSchema>;
export const AdminAuthAuditModel =
  (models.AdminAuthAudit as Model<AdminAuthAudit> | undefined) ??
  model<AdminAuthAudit>("AdminAuthAudit", adminAuthAuditSchema);
