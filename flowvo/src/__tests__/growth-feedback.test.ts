import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSession, generateSlug, hashPassword } from "@/lib/auth";
import {
  createShakeDetectorState,
  evaluateShakeMotion,
  SHAKE_CONFIG,
} from "@/lib/shake-detector";
import { selectNextOnboardingStep } from "@/app/api/cron/onboarding-nudge/route";

let sessionCookieValue: string | null = null;
let otherCookieValue: string | null = null;
let businessAId = "";
let businessBId = "";
let createdFeedbackId = "";

const mockCookiesMap = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const val = mockCookiesMap.get(name);
      return val ? { name, value: val } : undefined;
    },
    set: (name: string, value: string) => {
      mockCookiesMap.set(name, value);
    },
    delete: (name: string) => {
      mockCookiesMap.delete(name);
    },
  }),
}));

describe("Shake-to-Report Detector (Unit)", () => {
  it("ignores calm resting motion and single bump, triggers on 2 sharp shakes in window", () => {
    const state = createShakeDetectorState();
    // Gentle resting gravity samples
    expect(
      evaluateShakeMotion(state, {
        x: 0,
        y: 9.8,
        z: 0.2,
        hasGravityIncluded: true,
        timestampMs: 1000,
      })
    ).toBe(false);
    expect(
      evaluateShakeMotion(state, {
        x: 0.2,
        y: 9.7,
        z: 0.1,
        hasGravityIncluded: true,
        timestampMs: 1100,
      })
    ).toBe(false);

    // Single linear spike should not trigger yet
    expect(
      evaluateShakeMotion(state, {
        x: SHAKE_CONFIG.LINEAR_THRESHOLD + 2,
        y: 0,
        z: 0,
        hasGravityIncluded: false,
        timestampMs: 1500,
      })
    ).toBe(false);

    // Second sharp spike within WINDOW_MS and after MIN_SPIKE_GAP_MS triggers modal
    expect(
      evaluateShakeMotion(state, {
        x: -(SHAKE_CONFIG.LINEAR_THRESHOLD + 3),
        y: 2,
        z: 0,
        hasGravityIncluded: false,
        timestampMs: 1500 + SHAKE_CONFIG.MIN_SPIKE_GAP_MS + 40,
      })
    ).toBe(true);

    // Immediate next shake within COOLDOWN_MS must be ignored
    expect(
      evaluateShakeMotion(state, {
        x: SHAKE_CONFIG.LINEAR_THRESHOLD + 5,
        y: 0,
        z: 0,
        hasGravityIncluded: false,
        timestampMs: 1800,
      })
    ).toBe(false);
  });
});

describe("Behaviour-Based Onboarding Email Selector (Unit)", () => {
  const createdAt = new Date("2026-12-01T10:00:00.000Z");

  it("sends stage 1 only after 24h when business has 0 requests/quotes/invoices", () => {
    expect(
      selectNextOnboardingStep({
        createdAt,
        onboardingStepSent: 0,
        lastOnboardingEmailAt: null,
        leadsCount: 0,
        quotesCount: 0,
        jobsCount: 0,
        invoicesCount: 0,
        now: new Date("2026-12-02T12:00:00.000Z"),
      })
    ).toBe(1);
  });

  it("skips stage 1 and stage 2 if business already created a quote, moving to stage 3 at 72h", () => {
    expect(
      selectNextOnboardingStep({
        createdAt,
        onboardingStepSent: 0,
        lastOnboardingEmailAt: null,
        leadsCount: 1,
        quotesCount: 1,
        jobsCount: 0,
        invoicesCount: 0,
        now: new Date("2026-12-03T12:00:00.000Z"),
      })
    ).toBeNull();

    expect(
      selectNextOnboardingStep({
        createdAt,
        onboardingStepSent: 0,
        lastOnboardingEmailAt: null,
        leadsCount: 1,
        quotesCount: 1,
        jobsCount: 0,
        invoicesCount: 0,
        now: new Date("2026-12-04T12:00:00.000Z"),
      })
    ).toBe(3);
  });

  it("enforces 20-hour cooldown between onboarding emails", () => {
    expect(
      selectNextOnboardingStep({
        createdAt,
        onboardingStepSent: 1,
        lastOnboardingEmailAt: new Date("2026-12-03T10:00:00.000Z"),
        leadsCount: 1,
        quotesCount: 0,
        jobsCount: 0,
        invoicesCount: 0,
        now: new Date("2026-12-03T18:00:00.000Z"),
      })
    ).toBeNull();
  });
});

describe("Feedback API, Shake Reports, Admin Feedback & Registration Attribution", () => {
  beforeAll(async () => {
    const hash = await hashPassword("StrongPass123!");
    const bizA = await prisma.business.create({
      data: {
        name: "Feedback Test Studio A",
        slug: generateSlug(`feedback-a-${Math.random()}`),
        email: `fb-a-${Date.now()}@example.com`,
        acquisitionSource: "Instagram",
      },
    });
    businessAId = bizA.id;

    const userA = await prisma.user.create({
      data: {
        email: `fb-user-a-${Date.now()}@example.com`,
        passwordHash: hash,
        name: "Owner A",
        businessId: bizA.id,
      },
    });
    sessionCookieValue = await createSession(userA.id);

    const bizB = await prisma.business.create({
      data: {
        name: "Feedback Test Studio B",
        slug: generateSlug(`feedback-b-${Math.random()}`),
        email: `fb-b-${Date.now()}@example.com`,
      },
    });
    businessBId = bizB.id;

    const userB = await prisma.user.create({
      data: {
        email: `fb-user-b-${Date.now()}@example.com`,
        passwordHash: hash,
        name: "Owner B",
        businessId: bizB.id,
      },
    });
    otherCookieValue = await createSession(userB.id);
  }, 60000);

  afterAll(async () => {
    if (businessAId || businessBId) {
      await prisma.business.deleteMany({
        where: { id: { in: [businessAId, businessBId].filter(Boolean) } },
      });
    }
  }, 60000);

  it("blocks unauthenticated feedback submissions (401) and cross-origin CSRF (403)", async () => {
    const { POST } = await import("@/app/api/feedback/route");

    const crossOriginReq = new NextRequest("http://localhost:3000/api/feedback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
      },
      body: JSON.stringify({
        category: "BUG",
        title: "Broken button",
        message: "Cannot tap quote button",
      }),
    });
    const csrfRes = await POST(crossOriginReq);
    expect(csrfRes.status).toBe(403);

    mockCookiesMap.clear();
    const unauthReq = new NextRequest("http://localhost:3000/api/feedback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        category: "BUG",
        title: "Broken button",
        message: "Cannot tap quote button",
      }),
    });
    const unauthRes = await POST(unauthReq);
    expect(unauthRes.status).toBe(401);
  });

  it("creates shake bug report for authenticated tenant and isolates GET /api/feedback by businessId", async () => {
    const { POST, GET } = await import("@/app/api/feedback/route");
    mockCookiesMap.set("flowvo_session", sessionCookieValue!);

    const req = new NextRequest("http://localhost:3000/api/feedback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({
        category: "BUG",
        title: "Mobile quote modal cut off",
        message: "When I shook my phone on /quotes/new, the save button was tight.",
        triggerSource: "SHAKE",
        pagePath: "/quotes/new",
        deviceInfo: "Touch · 390x844 · PWA",
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.feedback.triggerSource).toBe("SHAKE");
    expect(data.feedback.status).toBe("OPEN");
    createdFeedbackId = data.feedback.id;

    // Tenant A sees its report
    const getA = await GET();
    const dataA = await getA.json();
    expect(dataA.items.some((i: { id: string }) => i.id === createdFeedbackId)).toBe(true);

    // Tenant B must NOT see Tenant A's feedback
    mockCookiesMap.set("flowvo_session", otherCookieValue!);
    const getB = await GET();
    const dataB = await getB.json();
    expect(dataB.items.some((i: { id: string }) => i.id === createdFeedbackId)).toBe(false);
  });

  it("forbids non-admin tenants from updating feedback status on /api/admin/feedback/[id]", async () => {
    const { PATCH } = await import("@/app/api/admin/feedback/[id]/route");
    mockCookiesMap.clear();
    mockCookiesMap.set("flowvo_session", otherCookieValue!);

    const req = new NextRequest(
      `http://localhost:3000/api/admin/feedback/${createdFeedbackId}`,
      {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ status: "RESOLVED" }),
      }
    );
    const res = await PATCH(req, {
      params: Promise.resolve({ id: createdFeedbackId }),
    });
    expect(res.status).toBe(401);
  });

  it("enforces fail-closed auth and allows admin triage notes + resolvedAt updates", async () => {
    const { PATCH: patchBiz } = await import("@/app/api/admin/businesses/[id]/route");
    const { PATCH: patchFb } = await import("@/app/api/admin/feedback/[id]/route");

    mockCookiesMap.clear();
    mockCookiesMap.set("flowvo_session", sessionCookieValue!);
    const nonAdminBizRes = await patchBiz(
      new NextRequest(`http://localhost:3000/api/admin/businesses/${businessAId}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ adminNotes: "Unauthorized note" }),
      }),
      { params: Promise.resolve({ id: businessAId }) }
    );
    expect(nonAdminBizRes.status).toBe(401);

    const prevAdminEmails = process.env.PLATFORM_ADMIN_EMAILS;
    const ownerA = await prisma.user.findFirst({ where: { businessId: businessAId } });
    process.env.PLATFORM_ADMIN_EMAILS = ownerA!.email;

    try {
      const bizRes = await patchBiz(
        new NextRequest(`http://localhost:3000/api/admin/businesses/${businessAId}`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
          },
          body: JSON.stringify({ adminNotes: "Verified Nigerian merchant subaccount" }),
        }),
        { params: Promise.resolve({ id: businessAId }) }
      );
      expect(bizRes.status).toBe(200);
      const bizJson = await bizRes.json();
      expect(bizJson.business.adminNotes).toBe("Verified Nigerian merchant subaccount");

      const fbRes = await patchFb(
        new NextRequest(`http://localhost:3000/api/admin/feedback/${createdFeedbackId}`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
          },
          body: JSON.stringify({
            status: "RESOLVED",
            adminNotes: "Fixed quote modal spacing",
          }),
        }),
        { params: Promise.resolve({ id: createdFeedbackId }) }
      );
      expect(fbRes.status).toBe(200);
      const fbJson = await fbRes.json();
      expect(fbJson.feedback.status).toBe("RESOLVED");
      expect(fbJson.feedback.adminNotes).toBe("Fixed quote modal spacing");
      expect(fbJson.feedback.resolvedAt).toBeTruthy();
    } finally {
      if (prevAdminEmails === undefined) delete process.env.PLATFORM_ADMIN_EMAILS;
      else process.env.PLATFORM_ADMIN_EMAILS = prevAdminEmails;
    }
  });

  it("rejects unauthorized onboarding cron requests when CRON_SECRET is set", async () => {
    const prevSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "test-cron-secret-value";
    try {
      const { GET } = await import("@/app/api/cron/onboarding-nudge/route");
      const req = new NextRequest("http://localhost:3000/api/cron/onboarding-nudge", {
        method: "GET",
      });
      const res = await GET(req);
      expect(res.status).toBe(401);
    } finally {
      if (prevSecret === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prevSecret;
    }
  });
});
