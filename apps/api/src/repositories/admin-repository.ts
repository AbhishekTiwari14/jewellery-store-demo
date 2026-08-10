import { createHash } from "node:crypto";

import type {
  AdminAuthAuditEvent,
  AdminPermission,
  AdminRole,
} from "@jewellery/contracts";
import mongoose, { type HydratedDocument, type Types } from "mongoose";
import { Types as MongooseTypes } from "mongoose";

import {
  AdminAuthAuditModel,
  AdminSessionModel,
  type AdminSession,
  AdminUserModel,
  type AdminUser,
  BrandModel,
} from "../models/index.js";

export type AdminUserCreateInput = Readonly<{
  brandId: Types.ObjectId;
  email: string;
  isActive?: boolean;
  name: string;
  passwordHash: string;
  role: AdminRole;
}>;

export type AdminSessionCreateInput = Readonly<{
  adminUserId: string | Types.ObjectId;
  brandId: string | Types.ObjectId;
  expiresAt: Date;
  lastUsedAt?: Date;
  opaqueToken: string;
}>;

export type AdminLoginContext = Readonly<{
  brandId: string;
  brandName: string;
  user: AdminLoginUser | null;
}>;

export type AdminLoginUser = Readonly<{
  email: string;
  id: string;
  isActive: boolean;
  name: string;
  passwordHash: string;
  role: AdminRole;
}>;

export type AdminSessionAuthRecord = Readonly<{
  brandId: string;
  brandName: string;
  expiresAt: Date;
  id: string;
  lastUsedAt: Date;
  revokedAt?: Date;
  user: Readonly<{
    email: string;
    id: string;
    isActive: boolean;
    name: string;
    role: AdminRole;
  }>;
}>;

export type AdminAuditCreateInput = Readonly<{
  adminUserId?: string;
  brandId: string;
  emailHash?: string;
  event: AdminAuthAuditEvent;
  ipHash: string;
  occurredAt: Date;
  permission?: AdminPermission;
  reasonCode: string;
  requestId: string;
  sessionId?: string;
  userAgentHash: string;
}>;

export interface AdminRepositoryPort {
  appendAuthAudit(input: AdminAuditCreateInput): Promise<void>;
  createSession(
    input: AdminSessionCreateInput,
  ): Promise<HydratedDocument<AdminSession>>;
  findLoginContext(email: string): Promise<AdminLoginContext | null>;
  findSessionByTokenHash(
    tokenHash: string,
  ): Promise<AdminSessionAuthRecord | null>;
  markLoginSucceeded(adminUserId: string, now: Date): Promise<void>;
  revokeOtherBrandSessions(input: Readonly<{
    brandId: string;
    currentSessionId: string;
    now: Date;
  }>): Promise<number>;
  revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<boolean>;
  rotateSessionToken(input: Readonly<{
    currentTokenHash: string;
    newTokenHash: string;
    now: Date;
    sessionId: string;
  }>): Promise<boolean>;
  touchSession(sessionId: string, now: Date): Promise<void>;
}

export function hashOpaqueSessionToken(opaqueToken: string): string {
  return createHash("sha256").update(opaqueToken, "utf8").digest("hex");
}

type LoginUserLean = Readonly<{
  _id: Types.ObjectId;
  email: string;
  isActive: boolean;
  name: string;
  passwordHash: string;
  role: AdminRole;
}>;

type SessionLean = Readonly<{
  _id: Types.ObjectId;
  adminUserId: Types.ObjectId;
  brandId: Types.ObjectId;
  expiresAt: Date;
  lastUsedAt: Date;
  revokedAt?: Date | null;
}>;

export class AdminRepository implements AdminRepositoryPort {
  public async expireSessionForTesting(
    tokenHash: string,
    expiredAt: Date,
  ): Promise<boolean> {
    const result = await AdminSessionModel.collection.updateOne(
      { tokenHash },
      { $set: { expiresAt: expiredAt } },
    );
    return result.modifiedCount === 1;
  }

  public async revokeSessionForTesting(
    tokenHash: string,
    revokedAt: Date,
  ): Promise<boolean> {
    const result = await AdminSessionModel.collection.updateOne(
      { tokenHash },
      { $set: { revokedAt } },
    );
    return result.modifiedCount === 1;
  }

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

  public async findLoginContext(email: string): Promise<AdminLoginContext | null> {
    const brand = await BrandModel.findOne({ deletedAt: null })
      .sort({ _id: 1 })
      .select("_id name")
      .lean<{ _id: Types.ObjectId; name: string }>()
      .exec();

    if (brand === null) return null;

    const user = await AdminUserModel.findOne({
      brandId: brand._id,
      deletedAt: null,
      email,
    })
      .select("+passwordHash")
      .lean<LoginUserLean>()
      .exec();

    return {
      brandId: brand._id.toString(),
      brandName: brand.name,
      user:
        user === null
          ? null
          : {
              email: user.email,
              id: user._id.toString(),
              isActive: user.isActive,
              name: user.name,
              passwordHash: user.passwordHash,
              role: user.role,
            },
    };
  }

  public async findSessionByTokenHash(
    tokenHash: string,
  ): Promise<AdminSessionAuthRecord | null> {
    const session = await AdminSessionModel.findOne({ tokenHash })
      .lean<SessionLean>()
      .exec();

    if (session === null) return null;

    const [brand, user] = await Promise.all([
      BrandModel.findOne({ _id: session.brandId, deletedAt: null })
        .select("name")
        .lean<{ name: string }>()
        .exec(),
      AdminUserModel.findOne({
        _id: session.adminUserId,
        brandId: session.brandId,
        deletedAt: null,
      })
        .lean<{
          _id: Types.ObjectId;
          email: string;
          isActive: boolean;
          name: string;
          role: AdminRole;
        }>()
        .exec(),
    ]);

    if (brand === null || user === null) return null;

    return {
      brandId: session.brandId.toString(),
      brandName: brand.name,
      expiresAt: session.expiresAt,
      id: session._id.toString(),
      lastUsedAt: session.lastUsedAt,
      ...(session.revokedAt === null || session.revokedAt === undefined
        ? {}
        : { revokedAt: session.revokedAt }),
      user: {
        email: user.email,
        id: user._id.toString(),
        isActive: user.isActive,
        name: user.name,
        role: user.role,
      },
    };
  }

  public async markLoginSucceeded(adminUserId: string, now: Date): Promise<void> {
    await AdminUserModel.updateOne(
      { _id: new MongooseTypes.ObjectId(adminUserId) },
      { $set: { lastLoginAt: now } },
    ).exec();
  }

  public async touchSession(sessionId: string, now: Date): Promise<void> {
    await AdminSessionModel.updateOne(
      {
        _id: new MongooseTypes.ObjectId(sessionId),
        expiresAt: mongoose.trusted({ $gt: now }),
        revokedAt: null,
      },
      { $set: { lastUsedAt: now } },
    ).exec();
  }

  public async revokeSessionByTokenHash(
    tokenHash: string,
    now: Date,
  ): Promise<boolean> {
    const result = await AdminSessionModel.updateOne(
      { revokedAt: null, tokenHash },
      { $set: { revokedAt: now } },
    ).exec();

    return result.modifiedCount === 1;
  }

  public async rotateSessionToken(
    input: Readonly<{
      currentTokenHash: string;
      newTokenHash: string;
      now: Date;
      sessionId: string;
    }>,
  ): Promise<boolean> {
    const result = await AdminSessionModel.updateOne(
      {
        _id: new MongooseTypes.ObjectId(input.sessionId),
        expiresAt: mongoose.trusted({ $gt: input.now }),
        revokedAt: null,
        tokenHash: input.currentTokenHash,
      },
      {
        $set: {
          lastUsedAt: input.now,
          rotatedAt: input.now,
          tokenHash: input.newTokenHash,
        },
      },
      { runValidators: true },
    ).exec();

    return result.modifiedCount === 1;
  }

  public async revokeOtherBrandSessions(
    input: Readonly<{
      brandId: string;
      currentSessionId: string;
      now: Date;
    }>,
  ): Promise<number> {
    const result = await AdminSessionModel.updateMany(
      {
        _id: mongoose.trusted({
          $ne: new MongooseTypes.ObjectId(input.currentSessionId),
        }),
        brandId: new MongooseTypes.ObjectId(input.brandId),
        expiresAt: mongoose.trusted({ $gt: input.now }),
        revokedAt: null,
      },
      { $set: { revokedAt: input.now } },
    ).exec();

    return result.modifiedCount;
  }

  public async appendAuthAudit(input: AdminAuditCreateInput): Promise<void> {
    await AdminAuthAuditModel.create({
      brandId: new MongooseTypes.ObjectId(input.brandId),
      event: input.event,
      ipHash: input.ipHash,
      occurredAt: input.occurredAt,
      reasonCode: input.reasonCode,
      requestId: input.requestId,
      userAgentHash: input.userAgentHash,
      ...(input.adminUserId === undefined
        ? {}
        : { adminUserId: new MongooseTypes.ObjectId(input.adminUserId) }),
      ...(input.emailHash === undefined ? {} : { emailHash: input.emailHash }),
      ...(input.permission === undefined
        ? {}
        : { permission: input.permission }),
      ...(input.sessionId === undefined
        ? {}
        : { sessionId: new MongooseTypes.ObjectId(input.sessionId) }),
    });
  }
}
