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

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];

const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

const SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function chunkToWords(num: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;

  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} Hundred`);
  }
  if (remainder > 0) {
    if (hundreds > 0) parts.push("and");
    if (remainder < 20) {
      parts.push(ONES[remainder]);
    } else {
      const ten = Math.floor(remainder / 10);
      const unit = remainder % 10;
      parts.push(unit > 0 ? `${TENS[ten]}-${ONES[unit]}` : TENS[ten]);
    }
  }
  return parts.join(" ");
}

function integerToWords(n: number): string {
  if (n === 0) return "Zero";
  let value = Math.floor(n);
  const groups: { words: string; scaleIndex: number }[] = [];
  let scaleIndex = 0;

  while (value > 0) {
    const chunk = value % 1000;
    if (chunk > 0) {
      const chunkWords = chunkToWords(chunk);
      const scale = SCALES[scaleIndex] || "";
      groups.unshift({
        words: scale ? `${chunkWords} ${scale}` : chunkWords,
        scaleIndex,
      });
    }
    value = Math.floor(value / 1000);
    scaleIndex += 1;
  }

  return groups.map((g) => g.words).join(" ");
}

const CURRENCY_UNIT_NAMES: Record<
  string,
  { majorSingular: string; majorPlural: string; minorSingular: string; minorPlural: string }
> = {
  NGN: { majorSingular: "Naira", majorPlural: "Naira", minorSingular: "Kobo", minorPlural: "Kobo" },
  USD: { majorSingular: "Dollar", majorPlural: "Dollars", minorSingular: "Cent", minorPlural: "Cents" },
  GBP: { majorSingular: "Pound", majorPlural: "Pounds", minorSingular: "Penny", minorPlural: "Pence" },
  EUR: { majorSingular: "Euro", majorPlural: "Euros", minorSingular: "Cent", minorPlural: "Cents" },
  GHS: { majorSingular: "Cedi", majorPlural: "Cedis", minorSingular: "Pesewa", minorPlural: "Pesewas" },
  KES: { majorSingular: "Shilling", majorPlural: "Shillings", minorSingular: "Cent", minorPlural: "Cents" },
  ZAR: { majorSingular: "Rand", majorPlural: "Rand", minorSingular: "Cent", minorPlural: "Cents" },
  CAD: { majorSingular: "Canadian Dollar", majorPlural: "Canadian Dollars", minorSingular: "Cent", minorPlural: "Cents" },
  AUD: { majorSingular: "Australian Dollar", majorPlural: "Australian Dollars", minorSingular: "Cent", minorPlural: "Cents" },
};

export function formatAmountInWords(amountMinorUnits: number, currencyCode = "NGN"): string {
  const safeMinor = Math.max(0, Math.round(Number.isFinite(amountMinorUnits) ? amountMinorUnits : 0));
  const upperCode = (currencyCode || "NGN").trim().toUpperCase();
  const units = CURRENCY_UNIT_NAMES[upperCode] ?? {
    majorSingular: upperCode,
    majorPlural: upperCode,
    minorSingular: "Cent",
    minorPlural: "Cents",
  };

  const major = Math.floor(safeMinor / 100);
  const minor = safeMinor % 100;

  const majorWords = integerToWords(major);
  const majorLabel = major === 1 ? units.majorSingular : units.majorPlural;

  if (minor === 0) {
    return `${majorWords} ${majorLabel} Only`;
  }

  const minorWords = integerToWords(minor);
  const minorLabel = minor === 1 ? units.minorSingular : units.minorPlural;
  return `${majorWords} ${majorLabel} and ${minorWords} ${minorLabel} Only`;
}
