import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/prisma";
import { isSafePushEndpointUrl } from "@/lib/security";

export interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export function getPublicVapidKey(): string | null {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  return key && key.length > 10 ? key : null;
}

export function isWebPushConfigured(): boolean {
  const pub = getPublicVapidKey();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  return Boolean(pub && priv && priv.length > 10);
}

export function parsePushSubscriptions(raw?: string | null): StoredPushSubscription[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredPushSubscription =>
        Boolean(
          item &&
            typeof item.endpoint === "string" &&
            isSafePushEndpointUrl(item.endpoint) &&
            item.keys &&
            typeof item.keys.p256dh === "string" &&
            typeof item.keys.auth === "string"
        )
    );
  } catch {
    return [];
  }
}

/**
 * Dispatch an outside-app Web Push notification to all subscribed devices
 * for a business. Automatically prunes expired (404/410) device subscriptions
 * and never throws into calling business/webhook transactions.
 */
export async function sendPushNotificationToBusiness(
  businessId: string,
  payload: PushNotificationPayload
): Promise<{ sent: number; failed: number }> {
  if (process.env.NODE_ENV === "test" || !isWebPushConfigured()) {
    return { sent: 0, failed: 0 };
  }

  const publicKey = getPublicVapidKey()!;
  const privateKey = process.env.VAPID_PRIVATE_KEY!.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:support@settlevo.app";

  try {
    setVapidDetails(subject, publicKey, privateKey);

    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: { pushSubscriptions: true },
    });

    const subs = parsePushSubscriptions(business?.pushSubscriptions);
    if (subs.length === 0) {
      return { sent: 0, failed: 0 };
    }

    const message = JSON.stringify({
      title: payload.title,
      body: payload.body,
      url: payload.url || "/dashboard",
      tag: payload.tag || "settlevo-alert",
    });

    const expiredEndpoints = new Set<string>();
    let sent = 0;
    let failed = 0;

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await sendNotification(sub, message);
          sent += 1;
        } catch (err: unknown) {
          failed += 1;
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiredEndpoints.add(sub.endpoint);
          }
        }
      })
    );

    if (expiredEndpoints.size > 0) {
      const remaining = subs.filter((s) => !expiredEndpoints.has(s.endpoint));
      await prisma.business
        .update({
          where: { id: businessId },
          data: { pushSubscriptions: JSON.stringify(remaining) },
        })
        .catch(() => {});
    }

    return { sent, failed };
  } catch (err) {
    console.warn("[WebPush] Send error:", err);
    return { sent: 0, failed: 0 };
  }
}
