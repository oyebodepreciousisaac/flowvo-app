import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getCanonicalOrigin, isSameOrigin } from "@/lib/security";
import { processInvoicePaymentSuccess } from "@/lib/invoice-payment";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const invoice = await prisma.invoice.findFirst({
    where: {
      id,
      businessId: session.user.businessId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const origin = getCanonicalOrigin(request.nextUrl.origin);
  const result = await processInvoicePaymentSuccess({
    invoiceId: invoice.id,
    origin,
  });

  return NextResponse.json({
    ok: true,
    alreadyPaid: Boolean(result.alreadyPaid),
    invoice: result.invoice,
  });
}
