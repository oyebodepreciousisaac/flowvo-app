export interface RawActivityRow {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  leadId?: string | null;
  quoteId?: string | null;
  jobId?: string | null;
  invoiceId?: string | null;
  detail?: string | null;
  notificationRead?: boolean;
  notificationDismissed?: boolean;
  occurredAt: Date | string;
}

export interface FormattedNotification {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  leadId: string | null;
  quoteId: string | null;
  jobId: string | null;
  invoiceId: string | null;
  title: string;
  message: string;
  targetUrl: string;
  read: boolean;
  occurredAt: string;
}

export function getActivityTargetUrl(act: {
  invoiceId?: string | null;
  quoteId?: string | null;
  jobId?: string | null;
  leadId?: string | null;
}): string {
  if (act.invoiceId) return `/invoices/${act.invoiceId}`;
  if (act.quoteId) return `/quotes/${act.quoteId}`;
  if (act.jobId) return `/jobs/${act.jobId}`;
  if (act.leadId) return `/leads/${act.leadId}`;
  return "/dashboard";
}

export function formatActivityNotification(act: RawActivityRow): FormattedNotification {
  const targetUrl = getActivityTargetUrl(act);
  const occurredAt =
    typeof act.occurredAt === "string"
      ? act.occurredAt
      : act.occurredAt.toISOString();

  let title = "Business update";
  let message = act.detail || "";

  if (act.eventType === "payment.receipt_submitted") {
    title = "Bank transfer receipt uploaded";
    if (act.detail && act.detail.startsWith("{")) {
      try {
        const parsed = JSON.parse(act.detail) as {
          senderName?: string;
          bankName?: string;
          reference?: string;
        };
        const sender = parsed.senderName || "Customer";
        const bank = parsed.bankName ? ` via ${parsed.bankName}` : "";
        message = `${sender} uploaded transfer proof${bank}. Tap to verify & confirm.`;
      } catch {
        message = "A customer uploaded bank transfer proof. Tap to review.";
      }
    } else if (!message) {
      message = "A customer uploaded bank transfer proof. Tap to review.";
    }
  } else if (act.eventType === "lead.created") {
    title = "New customer request";
    if (!message) message = "A new customer enquiry just arrived.";
  } else if (act.eventType === "quote.accepted") {
    title = "Quote accepted";
    if (!message) message = "Your customer accepted the quote.";
  } else if (act.eventType === "quote.declined") {
    title = "Quote declined";
    if (!message) message = "A customer declined a quote.";
  } else if (act.eventType === "invoice.paid") {
    title = "Payment received";
    if (!message) message = "An invoice has been marked paid.";
  } else if (act.eventType === "invoice.overdue") {
    title = "Invoice overdue";
    if (!message) message = "An unpaid invoice has passed its due date.";
  } else if (act.eventType.includes("reminder") || act.eventType.includes("followup")) {
    title = "Reminder sent";
    if (!message) message = "Follow-up reminder sent to customer.";
  } else if (act.eventType === "invoice.drafted" || act.eventType === "invoice.sent") {
    title = act.eventType === "invoice.sent" ? "Invoice sent" : "Invoice ready";
    if (!message) message = "Check invoice details.";
  } else if (act.eventType.startsWith("job.")) {
    title = "Work update";
    if (!message) message = "Work progress updated.";
  } else if (!message) {
    message = act.eventType.replace(/\./g, " ");
  }

  return {
    id: act.id,
    eventType: act.eventType,
    entityType: act.entityType,
    entityId: act.entityId,
    leadId: act.leadId ?? null,
    quoteId: act.quoteId ?? null,
    jobId: act.jobId ?? null,
    invoiceId: act.invoiceId ?? null,
    title,
    message,
    targetUrl,
    read: Boolean(act.notificationRead),
    occurredAt,
  };
}
