import { NextRequest, NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";
import { isSameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await destroySession();

  const accept = request.headers.get("accept") || "";
  if (accept.includes("application/json")) {
    return NextResponse.json({ ok: true, redirectTo: "/login" });
  }

  // Relative Location keeps logout strictly on the active origin so PWA/preview hosts never redirect cross-origin.
  return new Response(null, {
    status: 303,
    headers: { Location: "/login" },
  });
}
