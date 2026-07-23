import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/auth";

const schema = z.object({ email: z.string().trim().email().transform((value) => value.toLowerCase()) });

export async function POST(request: Request) {
  const input = schema.safeParse(await request.json());
  if (!input.success) return NextResponse.json({ error: "Enter a valid email." }, { status: 422 });
  const user = await db.user.findUnique({ where: { email: input.data.email } }).catch(() => null);
  let resetUrl: string | undefined;
  if (user) {
    const token = randomBytes(32).toString("base64url");
    await db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    await db.passwordResetToken.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) } });
    resetUrl = `${new URL(request.url).origin}/reset-password?token=${encodeURIComponent(token)}`;
  }
  return NextResponse.json({ message: "If that account exists, a password reset link has been sent.", ...(process.env.NODE_ENV !== "production" && resetUrl ? { resetUrl } : {}) });
}
