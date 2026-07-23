import { NextResponse } from "next/server";
import { runBackgroundWorker } from "@/lib/background-worker";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await runBackgroundWorker());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Background worker failed" }, { status: 500 });
  }
}
