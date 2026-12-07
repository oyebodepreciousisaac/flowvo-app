import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth";
import { escapeHtml, isSameOrigin, rateLimit } from "@/lib/security";
import { sendEmail } from "@/lib/email";
import { parsePlatformAdminEmails } from "@/lib/platform-admin";

const FEEDBACK_CATEGORIES = [
  "BUG",
  "FEATURE",
  "UX",
  "GENERAL",
  "TESTIMONIAL",
] as const;

const createFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES).default("BUG"),
  title: z
    .string()
    .trim()
    .min(3, "Please enter a short summary (at least 3 characters)")
    .max(120, "Summary must be 120 characters or fewer"),
  message: z
    .string()
    .trim()
    .min(5, "Please share a few details (at least 5 characters)")
    .max(2000, "Details must be 2000 characters or fewer"),
  triggerSource: z.enum(["BUTTON", "SHAKE"]).optional().default("BUTTON"),
  pagePath: z.string().trim().max(200).optional().nullable(),
  deviceInfo: z.string().trim().max(300).optional().nullable(),
});

const CATEGORY_LABELS: Record<(typeof FEEDBACK_CATEGORIES)[number], string> = {
  BUG: "Bug Report",
  FEATURE: "Feature Request",
  UX: "User Experience",
  GENERAL: "General Feedback",
  TESTIMONIAL: "Testimonial",
};

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const items = await prisma.feedback.findMany({
    where: { businessId: session.user.businessId },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: {
      id: true,
      category: true,
      title: true,
      message: true,
      triggerSource: true,
      pagePath: true,
      status: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { allowed, retryAfterMs } = rateLimit(
    `feedback:${session.user.id}`,
    10,
    60 * 60 * 1000
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many feedback submissions. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = createFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid feedback input", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { category, title, message, triggerSource, pagePath, deviceInfo } = parsed.data;
    const safePagePath =
      pagePath && pagePath.startsWith("/") ? pagePath.slice(0, 200) : null;

    const feedback = await prisma.$transaction(async (tx) => {
      const created = await tx.feedback.create({
        data: {
          businessId: session.user.businessId,
          userId: session.user.id,
          category,
          title,
          message,
          triggerSource,
          pagePath: safePagePath,
          deviceInfo: deviceInfo || null,
          status: "OPEN",
        },
        select: {
          id: true,
          category: true,
          title: true,
          message: true,
          triggerSource: true,
          pagePath: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.activityLog.create({
        data: {
          businessId: session.user.businessId,
          entityType: "feedback",
          entityId: created.id,
          eventType: "feedback.submitted",
          status: "SUCCESS",
          detail: `${CATEGORY_LABELS[category]} (${triggerSource}): ${title}`,
        },
      });

      return created;
    });

    // Notify platform owner email if configured (non-blocking, $0)
    const adminEmails = parsePlatformAdminEmails();
    if (adminEmails.length > 0) {
      const businessName = session.user.business?.name || "Settlevo Business";
      const safeBiz = escapeHtml(businessName);
      const safeEmail = escapeHtml(session.user.email);
      const safeTitle = escapeHtml(title);
      const safeMsg = escapeHtml(message).replace(/\n/g, "<br/>");
      const safePath = escapeHtml(safePagePath || "N/A");
      const safeDevice = escapeHtml(deviceInfo || "N/A");
      const label = CATEGORY_LABELS[category];

      void sendEmail({
        to: adminEmails[0],
        replyTo: session.user.email,
        fromName: "Settlevo Feedback",
        subject: `[${label}] ${title} — ${businessName}`,
        html: `<div style="font-family:sans-serif;max-width:560px;padding:20px;border:1px solid #d8dcdb;border-radius:8px;">
          <h2 style="margin:0 0 12px;color:#1a1d1a;">New ${escapeHtml(label)}</h2>
          <p style="margin:0 0 8px;color:#4a5150;"><strong>Business:</strong> ${safeBiz} (${safeEmail})</p>
          <p style="margin:0 0 8px;color:#4a5150;"><strong>Trigger:</strong> ${escapeHtml(triggerSource)} · <strong>Page:</strong> ${safePath}</p>
          <p style="margin:0 0 12px;color:#4a5150;"><strong>Device:</strong> ${safeDevice}</p>
          <div style="background:#f7f8f7;padding:14px;border-radius:6px;margin-top:8px;">
            <p style="margin:0 0 6px;font-weight:700;color:#1a1d1a;">${safeTitle}</p>
            <p style="margin:0;color:#4a5150;">${safeMsg}</p>
          </div>
        </div>`,
        text: `New ${label} from ${businessName} (${session.user.email})\nTrigger: ${triggerSource}\nPage: ${safePagePath || "N/A"}\nDevice: ${deviceInfo || "N/A"}\n\n${title}\n${message}`,
      });
    }

    return NextResponse.json({ ok: true, feedback }, { status: 201 });
  } catch (err) {
    console.error("[feedback POST]", err);
    return NextResponse.json(
      { error: "Unable to submit feedback right now. Please try again." },
      { status: 500 }
    );
  }
}
