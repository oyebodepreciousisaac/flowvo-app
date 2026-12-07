import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { formatAmount, getCurrencySymbol } from "./currency";

export { formatAmount, getCurrencySymbol };
export {
  formatDisplayPaymentReference,
  getInvoiceDocumentTypeLabel,
  getEffectiveInvoiceStatus,
  hasUsableEmail,
} from "./invoice-format";

/**
 * Generates a high-entropy 256-bit capability token for public invoice & receipt portals.
 */
export function generateInvoiceToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Returns the canonical customer-facing invoice view path using invoiceToken when available.
 */
export function getPublicInvoicePath(invoice: {
  id: string;
  invoiceToken?: string | null;
}): string {
  return `/invoices/view/${invoice.invoiceToken || invoice.id}`;
}

/**
 * Returns the canonical printable invoice/receipt path using invoiceToken when available.
 */
export function getPublicInvoicePrintPath(invoice: {
  id: string;
  invoiceToken?: string | null;
}): string {
  return `/invoices/${invoice.invoiceToken || invoice.id}/print`;
}

/**
 * Generates the next sequential invoice number for a business (e.g. INV-001, INV-002)
 */
export async function getNextInvoiceNumber(businessId: string): Promise<string> {
  const count = await prisma.invoice.count({
    where: { businessId },
  });
  const nextNum = count + 1;
  return `INV-${String(nextNum).padStart(3, "0")}`;
}

/**
 * Formats an amount in pence/smallest currency unit.
 * Kept for backward compatibility; accepts optional currency parameter.
 */
export function formatPence(pence: number, currency: string = "GBP"): string {
  return formatAmount(pence, currency);
}
