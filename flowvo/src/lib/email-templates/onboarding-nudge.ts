import { escapeHtml, escapeSafeHref } from "@/lib/security";

export interface OnboardingEmailPayload {
  subject: string;
  html: string;
  text: string;
}

function renderShell({
  title,
  greeting,
  paragraphs,
  ctaLabel,
  ctaUrl,
  footerNote,
}: {
  title: string;
  greeting: string;
  paragraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
}): string {
  const safeTitle = escapeHtml(title);
  const safeGreeting = escapeHtml(greeting);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeHref = escapeSafeHref(ctaUrl);
  const safeFooter = escapeHtml(footerNote);

  const bodyParagraphs = paragraphs
    .map(
      (p) =>
        `<p style="margin: 0 0 16px; font-size: 15px; color: #4a5150; line-height: 1.6;">${escapeHtml(
          p
        )}</p>`
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1a1d1a; background-color: #f7f8f7; margin: 0; padding: 24px;">
  <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #d8dcdb; border-radius: 8px; padding: 32px; box-sizing: border-box;">
    <h2 style="margin: 0 0 16px; font-size: 20px; font-weight: 700; color: #1a1d1a;">
      ${safeTitle}
    </h2>
    <p style="margin: 0 0 16px; font-size: 15px; color: #1a1d1a; font-weight: 600;">
      ${safeGreeting}
    </p>
    ${bodyParagraphs}
    <div style="text-align: center; margin: 28px 0 24px;">
      <a href="${safeHref}" style="display: inline-block; background-color: #1e7a6a; color: #ffffff; text-decoration: none; padding: 13px 28px; font-size: 15px; font-weight: 700; border-radius: 6px; box-sizing: border-box;">
        ${safeCtaLabel}
      </a>
    </div>
    <p style="margin: 0; font-size: 13px; color: #7a8580; text-align: center; line-height: 1.5;">
      ${safeFooter}
    </p>
  </div>
</body>
</html>`;
}

export function buildWelcomeEmail(params: {
  businessName: string;
  origin: string;
  enquiryUrl: string;
}): OnboardingEmailPayload {
  const settingsUrl = `${params.origin}/settings/profile`;
  const subject = `Welcome to Settlevo, ${params.businessName}`;
  const paragraphs = [
    "Your Settlevo workspace is ready. Settlevo keeps every customer request, quote, job, and payment in one clean place on your phone and desktop.",
    "Your fastest first step takes 2 minutes: add your business logo and bank or payment details in Settings so every quote and receipt looks official.",
    `Your public customer request link is also live: ${params.enquiryUrl}`,
  ];
  return {
    subject,
    html: renderShell({
      title: "Welcome to Settlevo",
      greeting: `Hi ${params.businessName},`,
      paragraphs,
      ctaLabel: "Complete Your Business Profile",
      ctaUrl: settingsUrl,
      footerNote: "Need help or found something confusing? Reply to this email or shake your phone inside Settlevo to send feedback anytime.",
    }),
    text: `${subject}\n\nHi ${params.businessName},\n\n${paragraphs.join("\n\n")}\n\nComplete your business profile: ${settingsUrl}`,
  };
}

export function buildFirstRequestNudgeEmail(params: {
  businessName: string;
  origin: string;
}): OnboardingEmailPayload {
  const leadsUrl = `${params.origin}/leads`;
  const subject = `Let's log your first customer request on Settlevo`;
  const paragraphs = [
    "Taking orders in scattered chats makes it easy to lose sizes, dates, or customer details.",
    "Try logging just one real WhatsApp, Instagram, or walk-in customer into Settlevo today — it takes 10 seconds with '+ New Request'.",
  ];
  return {
    subject,
    html: renderShell({
      title: "Add your first customer request",
      greeting: `Hi ${params.businessName},`,
      paragraphs,
      ctaLabel: "Add Your First Request",
      ctaUrl: leadsUrl,
      footerNote: "You received this because you haven't logged a customer request yet on Settlevo.",
    }),
    text: `${subject}\n\nHi ${params.businessName},\n\n${paragraphs.join("\n\n")}\n\nAdd your first request: ${leadsUrl}`,
  };
}

export function buildFirstQuoteNudgeEmail(params: {
  businessName: string;
  origin: string;
}): OnboardingEmailPayload {
  const quoteUrl = `${params.origin}/quotes/new`;
  const subject = `Stop typing prices in chat — send your first quote link`;
  const paragraphs = [
    "Sending prices as plain text messages often leads to back-and-forth about delivery fees, extras, and deposit terms.",
    "In Settlevo, you can pick items from your saved price list, choose upfront, deposit, or after-job billing, and send a clean link your client accepts in 1 tap.",
  ];
  return {
    subject,
    html: renderShell({
      title: "Send your first clean quote",
      greeting: `Hi ${params.businessName},`,
      paragraphs,
      ctaLabel: "Create Your First Quote",
      ctaUrl: quoteUrl,
      footerNote: "You received this because you haven't created a quote yet on Settlevo.",
    }),
    text: `${subject}\n\nHi ${params.businessName},\n\n${paragraphs.join("\n\n")}\n\nCreate your first quote: ${quoteUrl}`,
  };
}

export function buildCheckInEmail(params: {
  businessName: string;
  origin: string;
}): OnboardingEmailPayload {
  const dashboardUrl = `${params.origin}/dashboard`;
  const subject = `How is Settlevo working for ${params.businessName}?`;
  const paragraphs = [
    "We are constantly improving Settlevo based on what real solo owners and small teams tell us.",
    "If anything felt slow, confusing, or missing when quoting or tracking work, hit reply or use the in-app Feedback button (or shake your phone) — we read every note.",
  ];
  return {
    subject,
    html: renderShell({
      title: "Quick check-in from Settlevo",
      greeting: `Hi ${params.businessName},`,
      paragraphs,
      ctaLabel: "Open Your Dashboard",
      ctaUrl: dashboardUrl,
      footerNote: "Simply reply to this email anytime with questions or feature ideas.",
    }),
    text: `${subject}\n\nHi ${params.businessName},\n\n${paragraphs.join("\n\n")}\n\nOpen your dashboard: ${dashboardUrl}`,
  };
}
