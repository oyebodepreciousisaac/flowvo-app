import { NextRequest, NextResponse } from "next/server";
import { destroyPlatformAdminSession } from "@/lib/platform-admin";
import { isSameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await destroyPlatformAdminSession();
  return NextResponse.json({ ok: true });
}
