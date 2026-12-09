import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  createPaystackSubaccount,
  resolvePaystackAccountNumber,
  updatePaystackSubaccount,
} from "@/lib/paystack";
import { parseBusinessBankDetails } from "@/lib/bank-details";
import { decryptField, encryptField, getClientIp, isSameOrigin, rateLimit } from "@/lib/security";

const SUBACCOUNT_LIMIT = 10;
const SUBACCOUNT_WINDOW_MS = 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(request);
  const { allowed, retryAfterMs } = rateLimit(
    `subaccount:${session.user.businessId}:${ip}`,
    SUBACCOUNT_LIMIT,
    SUBACCOUNT_WINDOW_MS
  );
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many payout account link attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { bankCode, bankName, accountNumber } =
    (body as { bankCode?: string; bankName?: string; accountNumber?: string }) || {};

  if (!bankCode || !bankName || !accountNumber || accountNumber.trim().length !== 10) {
    return NextResponse.json(
      { error: "Bank name, bank code, and 10-digit NUBAN account number are required." },
      { status: 422 }
    );
  }

  const business = await prisma.business.findUnique({
    where: { id: session.user.businessId },
  });

  if (!business) {
    return NextResponse.json({ error: "Business not found" }, { status: 404 });
  }

  const customSecretKey = decryptField(business.paystackSecretKey);

  // 1. Resolve and verify account name with Paystack
  const resolveRes = await resolvePaystackAccountNumber({
    accountNumber: accountNumber.trim(),
    bankCode: bankCode.trim(),
    secretKey: customSecretKey,
  });

  if (!resolveRes.status || !resolveRes.accountName) {
    return NextResponse.json(
      { error: resolveRes.message || "Failed to verify bank account with Paystack." },
      { status: 422 }
    );
  }

  const verifiedAccountName = resolveRes.accountName;

  // 2. Update existing Paystack Subaccount or create a fresh one under active key
  let subaccountCode: string | null = null;
  try {
    if (business.paystackSubaccountCode) {
      const updateRes = await updatePaystackSubaccount({
        subaccountCode: business.paystackSubaccountCode,
        businessName: business.name,
        settlementBank: bankCode.trim(),
        accountNumber: accountNumber.trim(),
        percentageCharge: 0,
        secretKey: customSecretKey,
      });
      if (updateRes.status && updateRes.data?.subaccount_code) {
        subaccountCode = updateRes.data.subaccount_code;
      }
    }

    if (!subaccountCode) {
      const subRes = await createPaystackSubaccount({
        businessName: business.name,
        settlementBank: bankCode.trim(),
        accountNumber: accountNumber.trim(),
        percentageCharge: 0, // Direct 100% settlement to business bank
        secretKey: customSecretKey,
      });

      if (subRes.status && subRes.data?.subaccount_code) {
        subaccountCode = subRes.data.subaccount_code;
      } else {
        return NextResponse.json(
          { error: subRes.message || "Failed to create Paystack subaccount." },
          { status: 422 }
        );
      }
    }
  } catch (err: unknown) {
    console.error("[subaccount] Paystack connection failed:", err instanceof Error ? err.message : String(err));
    return NextResponse.json(
      { error: "Could not connect to Paystack right now. Please try again." },
      { status: 500 }
    );
  }

  // 3. Preserve existing customer transfer notes inside clean structured bank JSON
  const existingBank = parseBusinessBankDetails(business);
  const formattedPaymentDetails = JSON.stringify({
    bankName: bankName.trim(),
    accountName: verifiedAccountName,
    accountNumber: accountNumber.trim(),
    bankCode: bankCode.trim(),
    notes: existingBank.notes || "",
  });

  // 4. Update Business Record
  const updatedBusiness = await prisma.business.update({
    where: { id: business.id },
    data: {
      paystackSubaccountCode: subaccountCode,
      bankName: bankName.trim(),
      bankCode: bankCode.trim(),
      bankAccountNumber: accountNumber.trim(),
      bankAccountName: verifiedAccountName,
      paymentDetails: encryptField(formattedPaymentDetails),
      paymentGateway: "PAYSTACK",
      paymentsEnabled: true,
      country: "NG",
      currency: "NGN",
    },
  });

  // Log activity
  await prisma.activityLog.create({
    data: {
      businessId: business.id,
      entityType: "business",
      entityId: business.id,
      eventType: "payment.subaccount_linked",
      status: "SUCCESS",
      detail: `Bank account linked & Paystack Subaccount activated (${bankName} - ${accountNumber} - ${verifiedAccountName})`,
    },
  });

  return NextResponse.json({
    ok: true,
    subaccountCode,
    accountName: verifiedAccountName,
    business: {
      id: updatedBusiness.id,
      bankName: updatedBusiness.bankName,
      bankAccountNumber: updatedBusiness.bankAccountNumber,
      bankAccountName: updatedBusiness.bankAccountName,
      paystackSubaccountCode: updatedBusiness.paystackSubaccountCode,
      paymentsEnabled: updatedBusiness.paymentsEnabled,
      currency: updatedBusiness.currency,
    },
  });
}
