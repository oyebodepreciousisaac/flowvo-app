import type { LineItem } from "@/lib/email-templates/quote-email";

export interface QuotePricingInput {
  lineItems: Array<{
    id?: string;
    description: string;
    quantity: number;
    unitPricePence: number;
    lineTotalPence?: number;
  }>;
  discountPence?: number;
  taxRateBps?: number; // basis points: 750 = 7.5%, max 10000 = 100%
  deliveryFeePence?: number;
}

export interface ComputedQuotePricing {
  lineItems: LineItem[];
  subtotal: number;
  discountPence: number;
  taxRateBps: number;
  taxPence: number;
  deliveryFeePence: number;
  total: number;
}

/**
 * Deterministic server- and client-shared pricing math in smallest currency units.
 */
export function computeQuoteTotals(input: QuotePricingInput): ComputedQuotePricing {
  const normalizedItems: LineItem[] = input.lineItems.map((item, idx) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unitPrice = Math.max(0, Math.round(Number(item.unitPricePence) || 0));
    const lineTotal = Math.round(qty * unitPrice);
    return {
      id: item.id || `item-${idx + 1}`,
      description: item.description.trim(),
      quantity: qty,
      unitPricePence: unitPrice,
      lineTotalPence: lineTotal,
    };
  });

  const subtotal = normalizedItems.reduce((sum, it) => sum + it.lineTotalPence, 0);
  const rawDiscount = Math.max(0, Math.round(Number(input.discountPence) || 0));
  const discountPence = Math.min(rawDiscount, subtotal);

  const taxableBase = Math.max(0, subtotal - discountPence);
  const taxRateBps = Math.min(10000, Math.max(0, Math.round(Number(input.taxRateBps) || 0)));
  const taxPence = taxRateBps > 0 ? Math.round((taxableBase * taxRateBps) / 10000) : 0;

  const deliveryFeePence = Math.max(0, Math.round(Number(input.deliveryFeePence) || 0));
  const total = taxableBase + taxPence + deliveryFeePence;

  return {
    lineItems: normalizedItems,
    subtotal,
    discountPence,
    taxRateBps,
    taxPence,
    deliveryFeePence,
    total,
  };
}

export interface DepositSplitBreakdown {
  depositPercent: number;
  balancePercent: number;
  depositAmount: number;
  balanceAmount: number;
}

/**
 * Deterministic deposit + balance split in smallest currency units.
 * Guarantees depositAmount + balanceAmount === totalSmallestUnit with zero rounding drift.
 */
export function computeDepositSplit(
  totalSmallestUnit: number,
  depositPercent: number
): DepositSplitBreakdown {
  const safeTotal = Math.max(0, Math.round(Number(totalSmallestUnit) || 0));
  const clampedPct = Math.min(99, Math.max(1, Math.round(Number(depositPercent) || 50)));
  const depositAmount = Math.round((safeTotal * clampedPct) / 100);
  const balanceAmount = Math.max(0, safeTotal - depositAmount);

  return {
    depositPercent: clampedPct,
    balancePercent: 100 - clampedPct,
    depositAmount,
    balanceAmount,
  };
}

