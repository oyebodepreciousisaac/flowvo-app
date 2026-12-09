import nodemailer from "nodemailer";
import { sanitizeEmailHeaderDisplayName } from "@/lib/security";

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  replyTo?: string;
  tags?: Array<{ name: string; value: string }>;
}

function buildEffectiveResendFrom(safeFromName: string): string {
  const configuredFrom = process.env.EMAIL_FROM?.trim();
  if (configuredFrom) {
    // Scrub legacy "Flowvo" display branding if .env still carries the old default
    if (/^flowvo\s*</i.test(configuredFrom)) {
      return configuredFrom.replace(/^flowvo\s*</i, `${safeFromName} <`);
    }
    return configuredFrom;
  }

  if (process.env.EMAIL_FROM_DOMAIN?.trim()) {
    return `"${safeFromName}" <noreply@${process.env.EMAIL_FROM_DOMAIN.trim()}>`;
  }

  return `${safeFromName} <onboarding@resend.dev>`;
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
  fromName = "Settlevo",
  replyTo,
  tags,
}: SendEmailOptions): Promise<{ success: boolean; id?: string; error?: string }> {
  const safeFromName = sanitizeEmailHeaderDisplayName(fromName);
  const stagingOverride = process.env.STAGING_EMAIL_OVERRIDE;
  const recipient = stagingOverride && stagingOverride.trim().length > 0 ? stagingOverride : to;

  // Determine fallback reply-to
  const effectiveReplyTo = replyTo || process.env.REPLY_TO_EMAIL || process.env.GMAIL_USER || undefined;

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const emailFrom = buildEffectiveResendFrom(safeFromName);
  const smtpPass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS)?.trim();
  const smtpUser = (process.env.GMAIL_USER || process.env.SMTP_USER)?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();

  // In test environment or when no real Resend/SMTP credentials are provided, simulate cleanly
  const hasRealResend = Boolean(resendApiKey && resendApiKey !== "re_dev_placeholder");
  const hasSmtp = Boolean(smtpPass && smtpUser);

  if (process.env.NODE_ENV === "test" || (!hasRealResend && !hasSmtp)) {
    console.log(
      `[Email Simulation] To: ${recipient} (original: ${to}), From: ${emailFrom}, Subject: ${subject}`
    );
    return { success: true, id: `mock-${Date.now()}` };
  }

  let smtpError: string | undefined;

  // ─── 1. Gmail / Custom SMTP (Direct delivery if configured) ─────────────────
  if (hasSmtp && smtpUser && smtpPass) {
    try {
      const transporter = smtpHost
        ? nodemailer.createTransport({
            host: smtpHost,
            port: Number(process.env.SMTP_PORT || 465),
            secure: process.env.SMTP_SECURE !== "false",
            auth: { user: smtpUser, pass: smtpPass },
          })
        : nodemailer.createTransport({
            service: "gmail",
            auth: { user: smtpUser, pass: smtpPass },
          });

      const info = await transporter.sendMail({
        from: `"${safeFromName}" <${smtpUser}>`,
        to: recipient,
        subject,
        html,
        text,
        replyTo: effectiveReplyTo,
      });

      return { success: true, id: info.messageId };
    } catch (err: unknown) {
      smtpError = err instanceof Error ? err.message : "SMTP sending failed";
      console.error("[Email Error via SMTP]:", smtpError);
      if (!hasRealResend) {
        return { success: false, error: smtpError };
      }
    }
  }

  // ─── 2. Resend API ────────────────────────────────────────────────────────────
  if (hasRealResend && resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [recipient],
          subject,
          html,
          text,
          reply_to: effectiveReplyTo,
          ...(tags && tags.length > 0 ? { tags } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });

      const data = await res.json();
      if (!res.ok) {
        const message = data?.message || `Resend returned HTTP ${res.status}`;
        console.error(
          `[Email Error via Resend (${res.status})]: to=${recipient} from="${emailFrom}" reason="${message}"`
        );
        return { success: false, error: message };
      }

      return { success: true, id: data?.id };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error sending email";
      console.error("[Email Error via Resend]:", message);
      return { success: false, error: message };
    }
  }

  return { success: false, error: smtpError || "No email transport succeeded" };
}
