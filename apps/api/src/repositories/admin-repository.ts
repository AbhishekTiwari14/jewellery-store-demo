import { createHash } from "node:crypto";

import type { HydratedDocument, Types } from "mongoose";

import {
  AdminSessionModel,
  type AdminSession,
  AdminUserModel,
  type AdminUser,
} from "../models/index.js";

export type AdminUserCreateInput = Readonly<{
  brandId: Types.ObjectId;
  email: string;
  isActive?: boolean;
  name: string;
  passwordHash: string;
  role: "fulfilment" | "manager" | "marketing" | "owner";
}>;

export type AdminSessionCreateInput = Readonly<{
  adminUserId: Types.ObjectId;
  brandId: Types.ObjectId;
  expiresAt: Date;
  lastUsedAt?: Date;
  opaqueToken: string;
}>;

export function hashOpaqueSessionToken(opaqueToken: string): string {
  return createHash("sha256").update(opaqueToken, "utf8").digest("hex");
}

export class AdminRepository {
  public async createUser(
    input: AdminUserCreateInput,
  ): Promise<HydratedDocument<AdminUser>> {
    return AdminUserModel.create(input);
  }

  public async createSession(
    input: AdminSessionCreateInput,
  ): Promise<HydratedDocument<AdminSession>> {
    const { opaqueToken, ...session } = input;

    return AdminSessionModel.create({
      ...session,
      tokenHash: hashOpaqueSessionToken(opaqueToken),
    });
  }
}
