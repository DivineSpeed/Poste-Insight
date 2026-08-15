import { EventEmitter } from "node:events";
import type { User } from "@prisma/client";
import type { Request, Response } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app";
import { AUTH_COOKIE_NAME } from "../../lib/authCookie";
import { publish } from "../../lib/eventBus";
import { hashPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { stream } from "./notification.controller";

const app = createApp();
const PASSWORD = "correct-horse-battery-staple";

async function createUserInDb(email: string, role: "ADMIN" | "OFFICE_MANAGER" = "ADMIN") {
  return prisma.user.create({
    data: { email, fullName: "Test User", role, passwordHash: await hashPassword(PASSWORD) },
  });
}

async function loginCookie(email: string): Promise<string> {
  const response = await request(app).post("/auth/login").send({ email, password: PASSWORD });
  const setCookie = response.headers["set-cookie"] as unknown as string[] | undefined;
  const cookie = setCookie?.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
  if (!cookie) {
    throw new Error("login did not set a session cookie");
  }
  return cookie;
}

beforeEach(async () => {
  await resetDatabase();
});

describe("GET /notifications", () => {
  it("rejects an unauthenticated request", async () => {
    const response = await request(app).get("/notifications");
    expect(response.status).toBe(401);
  });

  it("only returns the authenticated user's own notifications, most-recent-first, with unreadCount", async () => {
    const me = await createUserInDb("me@example.com");
    const other = await createUserInDb("other@example.com");
    await prisma.notification.create({
      data: { recipientUserId: other.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "not mine" },
    });
    const older = await prisma.notification.create({
      data: { recipientUserId: me.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "older", isRead: true },
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newer = await prisma.notification.create({
      data: { recipientUserId: me.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "newer" },
    });

    const cookie = await loginCookie("me@example.com");
    const response = await request(app).get("/notifications").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.notifications.map((n: { id: string }) => n.id)).toEqual([newer.id, older.id]);
    expect(response.body.data.total).toBe(2);
    expect(response.body.data.unreadCount).toBe(1);
  });
});

describe("PATCH /notifications/:id/read", () => {
  it("marks the caller's own notification as read", async () => {
    const me = await createUserInDb("me@example.com");
    const notification = await prisma.notification.create({
      data: { recipientUserId: me.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });

    const cookie = await loginCookie("me@example.com");
    const response = await request(app).patch(`/notifications/${notification.id}/read`).set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect(response.body.data.notification.isRead).toBe(true);
  });

  it("returns 404 for another user's notification, not a leak", async () => {
    await createUserInDb("me@example.com");
    const other = await createUserInDb("other@example.com");
    const notification = await prisma.notification.create({
      data: { recipientUserId: other.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });

    const cookie = await loginCookie("me@example.com");
    const response = await request(app).patch(`/notifications/${notification.id}/read`).set("Cookie", cookie);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOTIFICATION_NOT_FOUND");
  });
});

describe("POST /notifications/read-all", () => {
  it("marks only the caller's own unread notifications as read", async () => {
    const me = await createUserInDb("me@example.com");
    const other = await createUserInDb("other@example.com");
    const mine = await prisma.notification.create({
      data: { recipientUserId: me.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });
    const theirs = await prisma.notification.create({
      data: { recipientUserId: other.id, sourceType: "PASSWORD_RESET", sourceId: "x", message: "m" },
    });

    const cookie = await loginCookie("me@example.com");
    const response = await request(app).post("/notifications/read-all").set("Cookie", cookie);

    expect(response.status).toBe(200);
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: mine.id } })).isRead).toBe(true);
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: theirs.id } })).isRead).toBe(false);
  });
});

// A live SSE connection never completes its response, so driving this
// through supertest (which waits for the response to end) would hang —
// same reasoning as anomaly.controller.test.ts's own stream tests,
// exercised directly with a mock Request/Response instead.
function createMockResponse() {
  const mocks = { writeHead: vi.fn(), flushHeaders: vi.fn(), write: vi.fn(), end: vi.fn() };
  return { res: mocks as unknown as Response, mocks };
}

function createMockRequest(user: User): { req: Request; emitClose: () => void } {
  const emitter = new EventEmitter();
  const req = Object.assign(emitter, { user }) as unknown as Request;
  return { req, emitClose: () => emitter.emit("close") };
}

describe("GET /notifications/stream (controller-level, see note above)", () => {
  it("only sends notification.created events addressed to the connected user", () => {
    const me = { id: "user-1" } as User;
    const { req } = createMockRequest(me);
    const { res, mocks } = createMockResponse();

    stream(req, res);
    publish("notification.created", {
      id: "n-1",
      recipientUserId: "user-1",
      sourceType: "PASSWORD_RESET",
      sourceId: "x",
      message: "for me",
      isRead: false,
      createdAt: new Date(),
    });
    publish("notification.created", {
      id: "n-2",
      recipientUserId: "user-2",
      sourceType: "PASSWORD_RESET",
      sourceId: "x",
      message: "not for me",
      isRead: false,
      createdAt: new Date(),
    });

    expect(mocks.write).toHaveBeenCalledWith(expect.stringContaining('"id":"n-1"'));
    expect(mocks.write).not.toHaveBeenCalledWith(expect.stringContaining('"id":"n-2"'));
  });

  it("stops receiving events once the request closes", () => {
    const me = { id: "user-1" } as User;
    const { req, emitClose } = createMockRequest(me);
    const { res, mocks } = createMockResponse();

    stream(req, res);
    emitClose();
    mocks.write.mockClear();
    publish("notification.created", {
      id: "n-1",
      recipientUserId: "user-1",
      sourceType: "PASSWORD_RESET",
      sourceId: "x",
      message: "for me",
      isRead: false,
      createdAt: new Date(),
    });

    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.end).toHaveBeenCalled();
  });
});
