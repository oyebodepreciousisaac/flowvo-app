import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateSlug } from "@/lib/auth";
import { formatActivityNotification } from "@/lib/notification-format";
import { parsePushSubscriptions } from "@/lib/web-push";

const mockGetCurrentSession = vi.fn();

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    getCurrentSession: () => mockGetCurrentSession(),
  };
});

describe("Notifications: Formatting, Persistent Dismiss & Push Parsing", () => {
  let bizAId: string;
  let bizBId: string;
  let logA1Id: string;
  let logA2Id: string;
  let logB1Id: string;

  beforeAll(async () => {
    const bizA = await prisma.business.create({
      data: {
        name: "Notif Studio A",
        slug: generateSlug(`notif-a-${Date.now()}`),
        email: `notif-a-${Date.now()}@example.com`,
      },
    });
    bizAId = bizA.id;

    const bizB = await prisma.business.create({
      data: {
        name: "Notif Studio B",
        slug: generateSlug(`notif-b-${Date.now()}`),
        email: `notif-b-${Date.now()}@example.com`,
      },
    });
    bizBId = bizB.id;

    const [a1, a2, b1] = await Promise.all([
      prisma.activityLog.create({
        data: {
          businessId: bizAId,
          entityType: "lead",
          entityId: "lead-1",
          eventType: "lead.created",
          detail: "New request from Chidi",
        },
      }),
      prisma.activityLog.create({
        data: {
          businessId: bizAId,
          entityType: "quote",
          entityId: "quote-1",
          eventType: "quote.accepted",
          detail: "Accepted for ₦25,000.00",
        },
      }),
      prisma.activityLog.create({
        data: {
          businessId: bizBId,
          entityType: "lead",
          entityId: "lead-b",
          eventType: "lead.created",
          detail: "Business B private alert",
        },
      }),
    ]);

    logA1Id = a1.id;
    logA2Id = a2.id;
    logB1Id = b1.id;

    mockGetCurrentSession.mockResolvedValue({
      user: {
        id: "user-a",
        email: "owner@studio-a.com",
        businessId: bizAId,
        business: bizA,
      },
    });
  }, 60000);

  afterAll(async () => {
    await prisma.business.deleteMany({
      where: { id: { in: [bizAId, bizBId] } },
    });
  }, 30000);

  it("formats raw JSON bank receipt logs into clean plain-English notifications", () => {
    const formatted = formatActivityNotification({
      id: "act-1",
      eventType: "payment.receipt_submitted",
      entityType: "quote",
      entityId: "q-1",
      quoteId: "q-1",
      detail: JSON.stringify({
        senderName: "Amaka Obi",
        bankName: "GTBank",
        reference: "INV-004",
      }),
      notificationRead: false,
      occurredAt: new Date("2026-12-04T05:00:00Z"),
    });

    expect(formatted.title).toBe("Bank transfer receipt uploaded");
    expect(formatted.message).toContain("Amaka Obi");
    expect(formatted.message).toContain("GTBank");
    expect(formatted.message).not.toContain("{");
    expect(formatted.targetUrl).toBe("/quotes/q-1");
  });

  it("validates Web Push subscription arrays safely and drops malformed items", () => {
    const valid = {
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      keys: { p256dh: "p256dh-key-12345", auth: "auth-secret-123" },
    };
    const parsed = parsePushSubscriptions(JSON.stringify([valid, { bad: true }]));
    expect(parsed).toEqual([valid]);
    expect(parsePushSubscriptions("invalid-json")).toEqual([]);
  });

  it("deletes a single notification persistently and enforces tenant isolation", async () => {
    const { GET: getNotifications } = await import("@/app/api/notifications/route");
    const { DELETE: deleteOne } = await import("@/app/api/notifications/[id]/route");

    // Cross-tenant delete attempt must fail with 404 and leave Business B untouched
    const crossReq = new NextRequest(`http://localhost:3000/api/notifications/${logB1Id}`, {
      method: "DELETE",
      headers: { origin: "http://localhost:3000" },
    });
    const crossRes = await deleteOne(crossReq, {
      params: Promise.resolve({ id: logB1Id }),
    });
    expect(crossRes.status).toBe(404);

    // Delete single notification for Business A
    const delReq = new NextRequest(`http://localhost:3000/api/notifications/${logA1Id}`, {
      method: "DELETE",
      headers: { origin: "http://localhost:3000" },
    });
    const delRes = await deleteOne(delReq, {
      params: Promise.resolve({ id: logA1Id }),
    });
    expect(delRes.status).toBe(200);

    // Refresh via GET — deleted item stays gone while second item remains
    const listRes = await getNotifications();
    const listData = await listRes.json();
    expect(listRes.status).toBe(200);
    const ids = (listData.notifications as Array<{ id: string }>).map((n) => n.id);
    expect(ids).not.toContain(logA1Id);
    expect(ids).toContain(logA2Id);
  }, 60000);
});
