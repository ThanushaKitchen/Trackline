import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/auth";
import { hashPassword } from "@/lib/security/password";

const schema = z.object({ token: z.string().min(20), password: z.string().min(12).max(200).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/) });

export async function POST(request: Request) {
  const input = schema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Use a valid reset link and a strong password." }, { status: 422 });
  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(input.data.token) } });
  if (!record || record.usedAt || record.expiresAt <= new Date()) return NextResponse.json({ error: "This reset link is invalid or expired." }, { status: 410 });
  const passwordHash = await hashPassword(input.data.password);
  await db.$transaction([db.user.update({ where: { id: record.userId }, data: { passwordHash } }), db.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }), db.session.deleteMany({ where: { userId: record.userId } })]);
  return NextResponse.json({ success: true });
}
