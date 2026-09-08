import mongoose, { type InferSchemaType, type Model } from "mongoose";
import { requiredString } from "./schema-helpers.js";
const { model, models, Schema } = mongoose;
export const adminConfigurationAuditSchema = new Schema({
  action: { enum: ["configuration_imported", "content_updated", "discount_archived", "discount_created", "discount_updated", "settings_updated", "storefront_configuration_updated"], immutable: true, required: true, type: String },
  actorAdminUserId: { immutable: true, ref: "AdminUser", required: true, type: Schema.Types.ObjectId }, actorName: { ...requiredString, immutable: true },
  brandId: { immutable: true, ref: "Brand", required: true, type: Schema.Types.ObjectId }, changeSummary: { immutable: true, required: true, type: [String] },
  entityId: { default: null, immutable: true, type: Schema.Types.ObjectId }, occurredAt: { default: Date.now, immutable: true, type: Date },
}, { strict: "throw", timestamps: { createdAt: true, updatedAt: false }, versionKey: false });
adminConfigurationAuditSchema.pre(["deleteMany", "deleteOne", "findOneAndDelete", "findOneAndReplace", "findOneAndUpdate", "replaceOne", "updateMany", "updateOne"], function preventAuditMutation() { throw new Error("Configuration audit entries are immutable."); });
adminConfigurationAuditSchema.index({ brandId: 1, occurredAt: -1 }, { name: "configuration_audit_brand_time" });
export type AdminConfigurationAudit = InferSchemaType<typeof adminConfigurationAuditSchema>;
export const AdminConfigurationAuditModel = (models.AdminConfigurationAudit as Model<AdminConfigurationAudit> | undefined) ?? model<AdminConfigurationAudit>("AdminConfigurationAudit", adminConfigurationAuditSchema);
