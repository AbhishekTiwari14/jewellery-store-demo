import {
  ADMIN_CATALOGUE_AUDIT_ACTIONS,
  PRODUCT_STATUSES,
} from "@jewellery/contracts";
import mongoose, { type InferSchemaType, type Model } from "mongoose";

import { baseSchemaOptions, requiredString } from "./schema-helpers.js";

const { model, models, Schema } = mongoose;

export const adminCatalogueAuditSchema = new Schema(
  {
    action: {
      enum: ADMIN_CATALOGUE_AUDIT_ACTIONS,
      immutable: true,
      required: true,
      type: String,
    },
    actorAdminUserId: {
      immutable: true,
      ref: "AdminUser",
      required: true,
      type: Schema.Types.ObjectId,
    },
    actorName: { ...requiredString, immutable: true },
    brandId: {
      immutable: true,
      index: true,
      ref: "Brand",
      required: true,
      type: Schema.Types.ObjectId,
    },
    changeSummary: {
      immutable: true,
      required: true,
      type: [String],
      validate: {
        message: "Audit entries require one to thirty change descriptions.",
        validator: (value: string[]) => value.length >= 1 && value.length <= 30,
      },
    },
    entityId: {
      immutable: true,
      required: true,
      type: Schema.Types.ObjectId,
    },
    entityType: {
      enum: ["collection", "product"],
      immutable: true,
      required: true,
      type: String,
    },
    fromStatus: {
      default: null,
      enum: [...PRODUCT_STATUSES, null],
      immutable: true,
      type: String,
    },
    sourceEntityId: {
      default: null,
      immutable: true,
      type: Schema.Types.ObjectId,
    },
    toStatus: {
      default: null,
      enum: [...PRODUCT_STATUSES, null],
      immutable: true,
      type: String,
    },
  },
  { ...baseSchemaOptions, timestamps: { createdAt: true, updatedAt: false } },
);

adminCatalogueAuditSchema.pre(
  [
    "deleteMany",
    "deleteOne",
    "findOneAndDelete",
    "findOneAndReplace",
    "findOneAndUpdate",
    "replaceOne",
    "updateMany",
    "updateOne",
  ],
  function preventCatalogueAuditMutation() {
    throw new Error("Catalogue audit entries are immutable.");
  },
);

adminCatalogueAuditSchema.index(
  { brandId: 1, entityType: 1, entityId: 1, createdAt: -1 },
  { name: "admin_catalogue_audit_entity_time" },
);
adminCatalogueAuditSchema.index(
  { brandId: 1, actorAdminUserId: 1, createdAt: -1 },
  { name: "admin_catalogue_audit_actor_time" },
);

export type AdminCatalogueAudit = InferSchemaType<
  typeof adminCatalogueAuditSchema
>;
export const AdminCatalogueAuditModel =
  (models.AdminCatalogueAudit as Model<AdminCatalogueAudit> | undefined) ??
  model<AdminCatalogueAudit>(
    "AdminCatalogueAudit",
    adminCatalogueAuditSchema,
  );
