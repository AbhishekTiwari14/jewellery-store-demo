import { createHash, randomBytes } from "node:crypto";

import {
  ERROR_CODES,
  adminLoginBodySchema,
  adminSessionTokenSchema,
  adminSessionViewSchema,
  type AdminLoginBody,
  type AdminPermission,
  type AdminRole,
  type AdminSessionView,
} from "@jewellery/contracts";
import { compare as comparePassword } from "bcryptjs";

import { AppError } from "../errors/app-error.js";
import {
  AdminRepository,
  hashOpaqueSessionToken,
  type AdminAuditCreateInput,
  type AdminRepositoryPort,
  type AdminSessionAuthRecord,
} from "../repositories/admin-repository.js";
import { permissionsForRole, roleHasPermission } from "./admin-permissions.js";

const ADMIN_SESSION_LIFETIME_MS = 8 * 60 * 60 * 1_000;
const DUMMY_PASSWORD_HASH =
  "$2b$12$0Tv7/UTI0W/yC6UXaaUQfuwHXHi/RI1gAs/6.xux1J7KFJEbkpJ.6";

export type AdminRequestContext = Readonly<{
  ipAddress: string;
  requestId: string;
  userAgent: string;
}>;

export type AdminAuthenticatedPrincipal = Readonly<{
  brandId: string;
  brandName: string;
  expiresAt: Date;
  permissions: readonly AdminPermission[];
  sessionId: string;
  user: Readonly<{
    email: string;
    id: string;
    name: string;
    role: AdminRole;
  }>;
}>;

export type AdminLoginResult = Readonly<{
  opaqueToken: string;
  session: AdminSessionView;
}>;

export interface AdminAuthServicePort {
  authenticate(
    opaqueToken: string | undefined,
    context: AdminRequestContext,
  ): Promise<AdminAuthenticatedPrincipal>;
  auditForbidden(
    principal: AdminAuthenticatedPrincipal,
    permission: AdminPermission,
    context: AdminRequestContext,
  ): Promise<void>;
  login(
    input: AdminLoginBody,
    context: AdminRequestContext,
  ): Promise<AdminLoginResult>;
  logout(
    opaqueToken: string | undefined,
    context: AdminRequestContext,
  ): Promise<void>;
  revokeOtherSessions(
    principal: AdminAuthenticatedPrincipal,
    context: AdminRequestContext,
  ): Promise<number>;
  rotate(
    opaqueToken: string | undefined,
    context: AdminRequestContext,
  ): Promise<AdminLoginResult>;
  toSessionView(principal: AdminAuthenticatedPrincipal): AdminSessionView;
}

type AdminAuthServiceDependencies = Readonly<{
  generateToken?: () => string;
  now?: () => Date;
  repository?: AdminRepositoryPort;
}>;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export class AdminAuthService implements AdminAuthServicePort {
  private readonly generateToken: () => string;
  private readonly now: () => Date;
  private readonly repository: AdminRepositoryPort;

  public constructor(dependencies: AdminAuthServiceDependencies = {}) {
    this.generateToken =
      dependencies.generateToken ??
      (() => randomBytes(32).toString("base64url"));
    this.now = dependencies.now ?? (() => new Date());
    this.repository = dependencies.repository ?? new AdminRepository();
  }

  public async login(
    input: AdminLoginBody,
    context: AdminRequestContext,
  ): Promise<AdminLoginResult> {
    const parsed = adminLoginBodySchema.parse(input);
    const loginContext = await this.repository.findLoginContext(parsed.email);

    if (loginContext === null) {
      throw new AppError({
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: "Admin authentication is not available.",
        statusCode: 503,
      });
    }

    const passwordMatches = await comparePassword(
      parsed.password,
      loginContext.user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    const now = this.now();

    if (
      loginContext.user === null ||
      !loginContext.user.isActive ||
      !passwordMatches
    ) {
      await this.appendAudit({
        brandId: loginContext.brandId,
        context,
        email: parsed.email,
        event: "login_failed",
        now,
        reasonCode: "invalid_credentials",
        ...(loginContext.user === null
          ? {}
          : { adminUserId: loginContext.user.id }),
      });
      throw this.unauthorized("Invalid email or password.");
    }

    const opaqueToken = this.generateToken();
    const expiresAt = new Date(now.getTime() + ADMIN_SESSION_LIFETIME_MS);
    const session = await this.repository.createSession({
      adminUserId: loginContext.user.id,
      brandId: loginContext.brandId,
      expiresAt,
      lastUsedAt: now,
      opaqueToken,
    });
    await this.repository.markLoginSucceeded(loginContext.user.id, now);
    const principal: AdminAuthenticatedPrincipal = {
      brandId: loginContext.brandId,
      brandName: loginContext.brandName,
      expiresAt,
      permissions: permissionsForRole(loginContext.user.role),
      sessionId: session._id.toString(),
      user: {
        email: loginContext.user.email,
        id: loginContext.user.id,
        name: loginContext.user.name,
        role: loginContext.user.role,
      },
    };
    await this.appendAudit({
      adminUserId: principal.user.id,
      brandId: principal.brandId,
      context,
      email: principal.user.email,
      event: "login_succeeded",
      now,
      reasonCode: "credentials_verified",
      sessionId: principal.sessionId,
    });

    return { opaqueToken, session: this.toSessionView(principal) };
  }

  public async authenticate(
    opaqueToken: string | undefined,
    context: AdminRequestContext,
  ): Promise<AdminAuthenticatedPrincipal> {
    const tokenResult = adminSessionTokenSchema.safeParse(opaqueToken);

    if (!tokenResult.success) throw this.unauthorized();

    const session = await this.repository.findSessionByTokenHash(
      hashOpaqueSessionToken(tokenResult.data),
    );

    if (session === null) throw this.unauthorized();

    const now = this.now();

    if (session.revokedAt !== undefined || !session.user.isActive) {
      await this.appendSessionAudit(
        session,
        context,
        now,
        "session_revoked",
        session.user.isActive ? "session_revoked" : "user_inactive",
      );
      throw this.unauthorized();
    }

    if (session.expiresAt.getTime() <= now.getTime()) {
      await this.appendSessionAudit(
        session,
        context,
        now,
        "session_expired",
        "absolute_expiry_reached",
      );
      throw this.unauthorized();
    }

    await this.repository.touchSession(session.id, now);
    return this.toPrincipal(session);
  }

  public async logout(
    opaqueToken: string | undefined,
    context: AdminRequestContext,
  ): Promise<void> {
    const tokenResult = adminSessionTokenSchema.safeParse(opaqueToken);

    if (!tokenResult.success) return;

    const tokenHash = hashOpaqueSessionToken(tokenResult.data);
    const session = await this.repository.findSessionByTokenHash(tokenHash);

    if (session === null) return;

    const now = this.now();
    const revoked = await this.repository.revokeSessionByTokenHash(
      tokenHash,
      now,
    );

    if (revoked) {
      await this.appendSessionAudit(
        session,
        context,
        now,
        "logout",
        "user_logout",
      );
    }
  }

  public async rotate(
    opaqueToken: string | undefined,
    context: AdminRequestContext,
  ): Promise<AdminLoginResult> {
    const principal = await this.authenticate(opaqueToken, context);
    const currentToken = adminSessionTokenSchema.parse(opaqueToken);
    const newToken = this.generateToken();
    const now = this.now();
    const rotated = await this.repository.rotateSessionToken({
      currentTokenHash: hashOpaqueSessionToken(currentToken),
      newTokenHash: hashOpaqueSessionToken(newToken),
      now,
      sessionId: principal.sessionId,
    });

    if (!rotated) throw this.unauthorized();

    await this.appendAudit({
      adminUserId: principal.user.id,
      brandId: principal.brandId,
      context,
      email: principal.user.email,
      event: "session_rotated",
      now,
      reasonCode: "token_rotated",
      sessionId: principal.sessionId,
    });

    return { opaqueToken: newToken, session: this.toSessionView(principal) };
  }

  public async revokeOtherSessions(
    principal: AdminAuthenticatedPrincipal,
    context: AdminRequestContext,
  ): Promise<number> {
    const now = this.now();
    const revokedCount = await this.repository.revokeOtherBrandSessions({
      brandId: principal.brandId,
      currentSessionId: principal.sessionId,
      now,
    });
    await this.appendAudit({
      adminUserId: principal.user.id,
      brandId: principal.brandId,
      context,
      email: principal.user.email,
      event: "sessions_revoked",
      now,
      reasonCode: `revoked_${revokedCount}_other_sessions`,
      sessionId: principal.sessionId,
    });
    return revokedCount;
  }

  public async auditForbidden(
    principal: AdminAuthenticatedPrincipal,
    permission: AdminPermission,
    context: AdminRequestContext,
  ): Promise<void> {
    await this.appendAudit({
      adminUserId: principal.user.id,
      brandId: principal.brandId,
      context,
      email: principal.user.email,
      event: "access_forbidden",
      now: this.now(),
      permission,
      reasonCode: "permission_missing",
      sessionId: principal.sessionId,
    });
  }

  public toSessionView(
    principal: AdminAuthenticatedPrincipal,
  ): AdminSessionView {
    return adminSessionViewSchema.parse({
      brand: { id: principal.brandId, name: principal.brandName },
      expiresAt: principal.expiresAt.toISOString(),
      permissions: principal.permissions,
      user: principal.user,
    });
  }

  private toPrincipal(
    session: AdminSessionAuthRecord,
  ): AdminAuthenticatedPrincipal {
    return {
      brandId: session.brandId,
      brandName: session.brandName,
      expiresAt: session.expiresAt,
      permissions: permissionsForRole(session.user.role),
      sessionId: session.id,
      user: {
        email: session.user.email,
        id: session.user.id,
        name: session.user.name,
        role: session.user.role,
      },
    };
  }

  private async appendSessionAudit(
    session: AdminSessionAuthRecord,
    context: AdminRequestContext,
    now: Date,
    event: "logout" | "session_expired" | "session_revoked",
    reasonCode: string,
  ): Promise<void> {
    await this.appendAudit({
      adminUserId: session.user.id,
      brandId: session.brandId,
      context,
      email: session.user.email,
      event,
      now,
      reasonCode,
      sessionId: session.id,
    });
  }

  private async appendAudit(
    input: Readonly<{
      adminUserId?: string;
      brandId: string;
      context: AdminRequestContext;
      email?: string;
      event: AdminAuditCreateInput["event"];
      now: Date;
      permission?: AdminPermission;
      reasonCode: string;
      sessionId?: string;
    }>,
  ): Promise<void> {
    await this.repository.appendAuthAudit({
      brandId: input.brandId,
      event: input.event,
      ipHash: sha256(input.context.ipAddress),
      occurredAt: input.now,
      reasonCode: input.reasonCode,
      requestId: input.context.requestId,
      userAgentHash: sha256(input.context.userAgent),
      ...(input.adminUserId === undefined
        ? {}
        : { adminUserId: input.adminUserId }),
      ...(input.email === undefined
        ? {}
        : { emailHash: sha256(input.email.toLowerCase()) }),
      ...(input.permission === undefined
        ? {}
        : { permission: input.permission }),
      ...(input.sessionId === undefined
        ? {}
        : { sessionId: input.sessionId }),
    });
  }

  private unauthorized(message = "Admin authentication is required."): AppError {
    return new AppError({
      code: ERROR_CODES.UNAUTHORIZED,
      message,
      statusCode: 401,
    });
  }
}

export function principalHasPermission(
  principal: AdminAuthenticatedPrincipal,
  permission: AdminPermission,
): boolean {
  return roleHasPermission(principal.user.role, permission);
}
