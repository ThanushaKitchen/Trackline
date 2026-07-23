import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ready", database: "connected", timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: "unavailable", database: "disconnected", timestamp: new Date().toISOString() }, { status: 503 });
  }
}
