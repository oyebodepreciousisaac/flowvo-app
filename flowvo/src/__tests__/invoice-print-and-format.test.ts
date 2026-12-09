import { describe, it, expect } from "vitest";
import {
  formatAmountInWords,
  formatDisplayPaymentReference,
  getInvoiceDocumentTypeLabel,
  getEffectiveInvoiceStatus,
  getSafeHttpUrl,
  getSafeLogoSrc,
} from "@/lib/invoice-format";
import { buildQrSvgData, generateQrMatrix } from "@/lib/qr-svg";

describe("Invoice display formatting and safety helpers", () => {
  it("formats legacy FLOWVO_ and SETTLEVO_ gateway references into clean STL- codes", () => {
    expect(
      formatDisplayPaymentReference("FLOWVO_cmx84djsw000b1q1v7e3fdwbf_1796336507378")
    ).toBe("STL-36507378");
    expect(
      formatDisplayPaymentReference("SETTLEVO_cmx85f4wz0005t70t23rrnmug_1796338261014")
    ).toBe("STL-38261014");
  });

  it("scrubs legacy Flowvo text from non-standard references while preserving valid refs", () => {
    expect(formatDisplayPaymentReference("FLOWVO-MANUAL-09")).toBe("SETTLEVO-MANUAL-09");
    expect(formatDisplayPaymentReference("PAYSTACK-REF-9001")).toBe("PAYSTACK-REF-9001");
    expect(formatDisplayPaymentReference(null, "INV-007")).toBe("INV-007");
    expect(formatDisplayPaymentReference("   ")).toBeNull();
  });

  it("selects accurate document type labels based on status and tax", () => {
    expect(getInvoiceDocumentTypeLabel({ status: "PAID", taxPence: 500 })).toBe("Receipt");
    expect(getInvoiceDocumentTypeLabel({ status: "SENT", taxPence: 500 })).toBe("Tax Invoice");
    expect(getInvoiceDocumentTypeLabel({ status: "SENT", taxPence: 0, taxRateBps: 750 })).toBe(
      "Tax Invoice"
    );
    expect(getInvoiceDocumentTypeLabel({ status: "SENT", taxPence: 0, taxRateBps: 0 })).toBe(
      "Invoice"
    );
  });

  it("derives effective overdue status cleanly without mutating PAID or DRAFT", () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();

    expect(getEffectiveInvoiceStatus({ status: "SENT", dueDate: yesterday })).toBe("OVERDUE");
    expect(getEffectiveInvoiceStatus({ status: "SENT", dueDate: tomorrow })).toBe("SENT");
    expect(getEffectiveInvoiceStatus({ status: "PAID", dueDate: yesterday })).toBe("PAID");
    expect(getEffectiveInvoiceStatus({ status: "DRAFT", dueDate: yesterday })).toBe("DRAFT");
  });

  it("blocks unsafe URLs for payment links and logo images", () => {
    expect(getSafeHttpUrl("https://checkout.paystack.com/abc123")).toBe(
      "https://checkout.paystack.com/abc123"
    );
    expect(getSafeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(getSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();

    expect(getSafeLogoSrc("/settlevo-logo.png")).toBe("/settlevo-logo.png");
    expect(getSafeLogoSrc("//evil.example/logo.png")).toBeNull();
    expect(getSafeLogoSrc("data:image/png;base64,iVBORw0KGgo=")).toBe(
      "data:image/png;base64,iVBORw0KGgo="
    );
    expect(getSafeLogoSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
  });

  it("converts invoice totals into official amount-in-words across currencies", () => {
    expect(formatAmountInWords(107500000, "NGN")).toBe(
      "One Million Seventy-Five Thousand Naira Only"
    );
    expect(formatAmountInWords(125050, "NGN")).toBe(
      "One Thousand Two Hundred and Fifty Naira and Fifty Kobo Only"
    );
    expect(formatAmountInWords(14732, "USD")).toBe(
      "One Hundred and Forty-Seven Dollars and Thirty-Two Cents Only"
    );
    expect(formatAmountInWords(0, "GBP")).toBe("Zero Pounds Only");
  });

  it("generates a structurally valid offline QR matrix and SVG path for payment links", () => {
    const url = "https://checkout.paystack.com/settlevo-live-ref-12345";
    const matrix = generateQrMatrix(url);
    expect(matrix).not.toBeNull();
    if (!matrix) return;

    const size = matrix.length;
    expect(size).toBeGreaterThanOrEqual(25);

    // Finder patterns (7x7 borders & 3x3 cores) + dark module must be intact
    expect(matrix[0][0]).toBe(1);
    expect(matrix[1][1]).toBe(0);
    expect(matrix[3][3]).toBe(1);
    expect(matrix[0][size - 1]).toBe(1);
    expect(matrix[size - 1][0]).toBe(1);
    expect(matrix[size - 8][8]).toBe(1); // Dark module

    // Timing patterns alternate dark/light cleanly
    expect(matrix[6][8]).toBe(1);
    expect(matrix[6][9]).toBe(0);
    expect(matrix[8][6]).toBe(1);
    expect(matrix[9][6]).toBe(0);

    const svg = buildQrSvgData(url);
    expect(svg).not.toBeNull();
    expect(svg?.viewBoxSize).toBe(size + 4);
    expect(svg?.pathData.startsWith("M")).toBe(true);
  });
});
