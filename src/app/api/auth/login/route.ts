import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { createDatabaseSession, createDemoSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/security/password";

const schema = z.object({ email: z.string().trim().email().transform((value) => value.toLowerCase()), password: z.string().min(8).max(200) });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 422 });
  try {
    const user = await db.user.findUnique({ where: { email: parsed.data.email } });
    if (!user?.passwordHash || !(await verifyPassword(parsed.data.password, user.passwordHash))) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    if (!user.emailVerifiedAt) return NextResponse.json({ error: "Verify your email before signing in." }, { status: 403 });
    await createDatabaseSession(user.id);
    return NextResponse.json({ data: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl, onboardingCompleted: Boolean(user.onboardingCompletedAt) }, mode: "database" });
  } catch {
    if (process.env.NODE_ENV !== "production" && parsed.data.email === "demo@trackline.dev" && parsed.data.password === "TracklineDemo123!") {
      await createDemoSession();
      return NextResponse.json({ data: { id: "demo-user", email: parsed.data.email, name: "Dheeraj K", avatarUrl: null, onboardingCompleted: true }, mode: "demo" });
    }
    return NextResponse.json({ error: "Authentication service is unavailable. Check the database connection." }, { status: 503 });
  }
}
