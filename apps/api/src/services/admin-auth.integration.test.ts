import { hash } from "bcryptjs";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { Types } from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import type { ApiEnvironment } from "../config/env.js";
import { connectToDatabase, disconnectFromDatabase } from "../db/connection.js";
import { ADMIN_SESSION_COOKIE_NAME } from "../lib/admin-session-cookie.js";
import { createLogger } from "../lib/logger.js";
import {
  AdminAuthAuditModel,
  AdminSessionModel,
  AdminUserModel,
  BrandModel,
} from "../models/index.js";
import { hashOpaqueSessionToken } from "../repositories/admin-repository.js";

const environment: ApiEnvironment = {
  corsAllowedOrigins: ["https://admin.example.test"],
  demoMode: true,
  logLevel: "silent",
  mongodbUri: "mongodb://127.0.0.1:27017/jewellery-test",
  nodeEnvironment: "test",
  orderAccessTokenSecret: "test-order-access-secret-with-at-least-32-characters",
  port: 4000,
  rateLimitMax: 1_000,
  rateLimitWindowMs: 60_000,
  storefrontUrl: "https://store.example.test",
  trustProxyHops: 0,
};

const ownerCredentials = {
  email: "owner@admin.example.test",
  password: "OwnerPassword!2026",
};
const marketingCredentials = {
  email: "marketing@admin.example.test",
  password: "MarketingPassword!2026",
};

let mongoServer: MongoMemoryReplSet | undefined;
let app: ReturnType<typeof createApp>;

function readSessionCookie(response: Readonly<{ headers: Record<string, unknown> }>): {
  cookie: string;
  token: string;
  raw: string;
} {
  const header = response.headers["set-cookie"];
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== "string") throw new Error("Expected an admin session cookie.");
  const cookie = raw.split(";", 1)[0];
  const token = cookie?.split("=", 2)[1];
  if (cookie === undefined || token === undefined) throw new Error("Invalid session cookie.");
  return { cookie, raw, token };
}

async function login(credentials = ownerCredentials) {
  const response = await request(app)
    .post("/api/v1/admin/auth/login")
    .set("Origin", "https://admin.example.test")
    .send(credentials)
    .expect(200);
  return { response, ...readSessionCookie(response) };
}

describe.sequential("admin authentication and RBAC", () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    await connectToDatabase(mongoServer.getUri("jewellery-step11-admin-tests"));
    await Promise.all([
      AdminAuthAuditModel.init(),
      AdminSessionModel.init(),
      AdminUserModel.init(),
      BrandModel.init(),
    ]);
    app = createApp(environment, {
      databaseReadinessProbe: () => true,
      logger: createLogger(environment),
    });
  }, 600_000);

  beforeEach(async () => {
    await AdminAuthAuditModel.collection.deleteMany({});
    await AdminSessionModel.collection.deleteMany({});
    await AdminUserModel.collection.deleteMany({});
    await BrandModel.collection.deleteMany({});

    const brandId = new Types.ObjectId();
    await BrandModel.create({
      _id: brandId,
      brandKey: "admin-test-brand",
      contact: { email: "care@example.test", phone: "+919000000001" },
      name: "Admin Test Jewellery",
      theme: {
        accentColour: "#B8894A",
        backgroundColour: "#FAF7F2",
        bodyFontFamily: "Inter",
        headingFontFamily: "Georgia",
        primaryColour: "#241B18",
        secondaryColour: "#E9DED2",
        textColour: "#332925",
      },
    });
    await AdminUserModel.create([
      {
        brandId,
        email: ownerCredentials.email,
        name: "Test Owner",
        passwordHash: await hash(ownerCredentials.password, 4),
        role: "owner",
      },
      {
        brandId,
        email: marketingCredentials.email,
        name: "Test Marketer",
        passwordHash: await hash(marketingCredentials.password, 4),
        role: "marketing",
      },
    ]);
  });

  afterAll(async () => {
    await disconnectFromDatabase();
    await mongoServer?.stop();
  });

  it("logs in with a hashed opaque token, secure cookie, audit and last-used support", async () => {
    const { cookie, raw, response, token } = await login();

    expect(raw).toContain("HttpOnly");
    expect(raw).toContain("Secure");
    expect(raw).toContain("SameSite=Lax");
    expect(raw).toContain("Path=/");
    expect(response.body.data.user.role).toBe("owner");
    expect(response.body.data.permissions).toContain("admin.users.manage");

    const session = await AdminSessionModel.findOne()
      .select("+tokenHash lastUsedAt")
      .lean()
      .exec();
    expect(session?.tokenHash).toBe(hashOpaqueSessionToken(token));
    expect(JSON.stringify(session)).not.toContain(token);

    const beforeTouch = session?.lastUsedAt.getTime() ?? 0;
    await new Promise((resolve) => setTimeout(resolve, 5));
    await request(app)
      .get("/api/v1/admin/auth/session")
      .set("Cookie", cookie)
      .expect(200);
    const touched = await AdminSessionModel.findById(session?._id).lean().exec();
    expect(touched?.lastUsedAt.getTime()).toBeGreaterThan(beforeTouch);
    expect(await AdminAuthAuditModel.countDocuments({ event: "login_succeeded" })).toBe(1);
  });

  it("rotates a session atomically and rejects the previous token", async () => {
    const first = await login();
    const rotatedResponse = await request(app)
      .post("/api/v1/admin/auth/rotate")
      .set("Cookie", first.cookie)
      .send({})
      .expect(200);
    const rotated = readSessionCookie(rotatedResponse);

    expect(rotated.token).not.toBe(first.token);
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", first.cookie).expect(401);
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", rotated.cookie).expect(200);
    const session = await AdminSessionModel.findOne().select("+tokenHash rotatedAt").lean().exec();
    expect(session?.tokenHash).toBe(hashOpaqueSessionToken(rotated.token));
    expect(session?.rotatedAt).toBeInstanceOf(Date);
  });

  it("logs out by revoking the session and clearing its cookie", async () => {
    const authenticated = await login();
    const response = await request(app)
      .post("/api/v1/admin/auth/logout")
      .set("Cookie", authenticated.cookie)
      .send({})
      .expect(200);

    expect(response.headers["set-cookie"]?.[0]).toContain(`${ADMIN_SESSION_COOKIE_NAME}=`);
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", authenticated.cookie).expect(401);
    expect(await AdminSessionModel.countDocuments({ revokedAt: { $ne: null } })).toBe(1);
    expect(await AdminAuthAuditModel.countDocuments({ event: "logout" })).toBe(1);
  });

  it("rejects expired and revoked sessions", async () => {
    const expired = await login();
    await AdminSessionModel.collection.updateOne(
      { tokenHash: hashOpaqueSessionToken(expired.token) },
      { $set: { expiresAt: new Date(Date.now() - 1_000) } },
    );
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", expired.cookie).expect(401);
    expect(await AdminAuthAuditModel.countDocuments({ event: "session_expired" })).toBe(1);

    const revoked = await login();
    await AdminSessionModel.collection.updateOne(
      { tokenHash: hashOpaqueSessionToken(revoked.token) },
      { $set: { revokedAt: new Date() } },
    );
    await request(app).get("/api/v1/admin/auth/session").set("Cookie", revoked.cookie).expect(401);
    expect(await AdminAuthAuditModel.countDocuments({ event: "session_revoked" })).toBe(1);
  });

  it("denies a missing permission and records the forbidden access", async () => {
    const marketing = await login(marketingCredentials);
    const response = await request(app)
      .post("/api/v1/admin/auth/sessions/revoke-others")
      .set("Cookie", marketing.cookie)
      .send({})
      .expect(403);

    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(
      await AdminAuthAuditModel.countDocuments({
        event: "access_forbidden",
        permission: "admin.sessions.revoke",
      }),
    ).toBe(1);
  });

  it("rate limits repeated failed login attempts", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app)
        .post("/api/v1/admin/auth/login")
        .send({ email: ownerCredentials.email, password: "WrongPassword!" })
        .expect(401);
    }
    const response = await request(app)
      .post("/api/v1/admin/auth/login")
      .send({ email: ownerCredentials.email, password: "WrongPassword!" })
      .expect(429);
    expect(response.body.error.code).toBe("RATE_LIMITED");
    expect(await AdminAuthAuditModel.countDocuments({ event: "login_failed" })).toBe(5);
  });
});
