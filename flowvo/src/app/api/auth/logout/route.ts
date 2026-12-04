import { NextRequest, NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";
import { getCanonicalOrigin, isSameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await destroySession();
  return NextResponse.redirect(new URL("/login", getCanonicalOrigin(request.nextUrl.origin)), 303);
}
