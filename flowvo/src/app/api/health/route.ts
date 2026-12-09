import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPaystackKeyMode } from "@/lib/paystack";

function getDbLocationType(): "local" | "remote" | "unconfigured" {
  const url = process.env.DATABASE_URL || "";
  if (!url) return "unconfigured";
  if (url.includes("localhost") || url.includes("127.0.0.1")) return "local";
  return "remote";
}

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      db: "connected",
      dbLocation: getDbLocationType(),
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown",
      paystackMode: getPaystackKeyMode(),
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    console.error("[health] DB connectivity error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { status: "error", db: "disconnected", timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}
