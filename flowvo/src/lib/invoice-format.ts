/**
 * Pure browser- and server-safe formatting helpers for invoices and receipts.
 */

export function formatDisplayPaymentReference(
  paymentReference: string | null | undefined,
  fallbackInvoiceNumber?: string
): string | null {
  const trimmed = paymentReference?.trim();
  if (!trimmed) {
    return fallbackInvoiceNumber ?? null;
  }

  const generatedRefMatch = trimmed.match(/^(?:FLOWVO|SETTLEVO)_[^_]+_(\d+)$/i);
  if (generatedRefMatch?.[1]) {
    return `STL-${generatedRefMatch[1].slice(-8).toUpperCase()}`;
  }

  return trimmed.replace(/flowvo/gi, "SETTLEVO");
}

export function getInvoiceDocumentTypeLabel(params: {
  status: string;
  taxPence?: number;
  taxRateBps?: number;
}): "Receipt" | "Tax Invoice" | "Invoice" {
  if (params.status === "PAID") {
    return "Receipt";
  }
  if ((params.taxPence ?? 0) > 0 || (params.taxRateBps ?? 0) > 0) {
    return "Tax Invoice";
  }
  return "Invoice";
}

export function getEffectiveInvoiceStatus(invoice: {
  status: string;
  dueDate: Date | string;
}): string {
  if (invoice.status === "PAID" || invoice.status === "DRAFT") {
    return invoice.status;
  }
  const dueTime = new Date(invoice.dueDate).getTime();
  if (!Number.isNaN(dueTime) && dueTime < Date.now()) {
    return "OVERDUE";
  }
  return invoice.status;
}

export function getSafeHttpUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function hasUsableEmail(email: string | null | undefined): boolean {
  if (!email || typeof email !== "string") return false;
  const trimmed = email.trim();
  return trimmed.length > 3 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function getSafeLogoSrc(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return getSafeHttpUrl(trimmed);
}
