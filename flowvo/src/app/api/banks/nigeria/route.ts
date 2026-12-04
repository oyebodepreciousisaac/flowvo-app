import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { listPaystackBanks } from "@/lib/paystack";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await listPaystackBanks("nigeria");
  return NextResponse.json({ ok: true, banks: result.banks });
}
