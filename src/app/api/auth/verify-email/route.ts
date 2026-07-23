import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/auth";

export async function GET(request: Request) {
  const url = new URL(request.url); const token = url.searchParams.get("token");
  if (!token) return NextResponse.redirect(new URL("/login?error=invalid_verification", url.origin));
  const record = await db.emailVerificationToken.findUnique({ where: { tokenHash: hashToken(token) } }).catch(() => null);
  if (!record || record.expiresAt <= new Date()) return NextResponse.redirect(new URL("/login?error=verification_expired", url.origin));
  await db.$transaction([db.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }), db.emailVerificationToken.deleteMany({ where: { userId: record.userId } })]);
  const returnTo = url.searchParams.get("returnTo"); const login = new URL("/login", url.origin); login.searchParams.set("verified", "1"); if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) login.searchParams.set("returnTo", returnTo);
  return NextResponse.redirect(login);
}
